import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  capabilityTableForChannel,
  loadBuildSurface,
  loadOpenBuildSurface,
  openPlugins,
  readOpenChannels,
  surfaceForOpenChannel,
} from './channel-surface.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('open channel surface', () => {
  it('computes the open edition from the channel file and the open plugin catalog', () => {
    const plugins = openPlugins(root)
    const channel = readOpenChannels(root).find((row) => row.id === 'android-oss-sideload')
    const { capabilities, config } = surfaceForOpenChannel(channel, plugins, root)
    assert.equal(channel.capabilities.appUpdate, undefined)
    assert.equal(capabilities.packApk, 'off')
    assert.equal(capabilities['ai.byok'], 'on')
    assert.equal(capabilities['home.dockVoice'], 'on')
    assert.equal(config.updateChannel, '')
    assert.equal(config.localeFallback, 'en')
    assert.equal(config.desktopDownloadUrl, '')
    assert.equal(config.publicSiteOrigin, 'https://sepzok.com')
    assert.equal(config.legalPaths['close-account'], '/account-delete.html')
    assert.equal(config.legalPack, 'en')
    assert.ok(config.updateHosts.includes('sepzok.com'))
    assert.ok(config.updateHosts.includes('www.sepzok.com'))
  })

  it('keeps unfinished modules off in the stable and experimental open channels', () => {
    const plugins = openPlugins(root)
    const experimental = readOpenChannels(root).find((row) => row.id === 'android-oss-x-sideload')
    const stable = readOpenChannels(root).find((row) => row.id === 'android-oss-sideload')
    assert.equal(capabilityTableForChannel(experimental, plugins)['ondevice.llm'], 'on')
    assert.equal(capabilityTableForChannel(experimental, plugins).packApk, 'on')
    assert.equal(capabilityTableForChannel(experimental, plugins)['module.draw'], 'on')
    for (const id of ['module.voxel', 'module.quoin', 'module.play']) {
      assert.equal(capabilityTableForChannel(experimental, plugins)[id], 'off', id)
      assert.equal(capabilityTableForChannel(stable, plugins)[id], 'off', id)
    }
    assert.equal(capabilityTableForChannel(stable, plugins)['ondevice.llm'], 'off')
  })

  it('does not consult the private matrix for an explicit community channel', async () => {
    const channels = readOpenChannels(root, null)
    assert.ok(channels.length)
    for (const channel of channels) {
      const opts = { rootDir: root, env: { VITE_CHANNEL_ID: channel.id } }
      const clean = await loadBuildSurface({ ...opts, assemblyRoot: null })
      const assembled = await loadBuildSurface({ ...opts, assemblyRoot: join(root, 'missing-matrix') })
      assert.deepEqual(assembled, clean)
      assert.equal(clean.community, true)
      assert.equal(clean.cloud.cloudProvider, 'none')
      assert.equal(clean.cloud.preferOfficial, 'own')
    }
  })

  it('rejects hosted services or private plugins in open manifests', () => {
    const channel = readOpenChannels(root, null).find(row => row.id === 'web-oss-x')
    const plugins = openPlugins(root)
    for (const fields of [{ cloudProvider: 'supabase' }, { preferOfficial: 'cloud' }]) {
      assert.throws(() => surfaceForOpenChannel({ ...channel, ...fields }, plugins), /open channels require/)
    }
    const id = channel.plugins[0]
    for (const distribution of ['commercial', undefined]) {
      plugins.set(id, { ...plugins.get(id), distribution })
      assert.throws(() => capabilityTableForChannel(channel, plugins), /not an open plugin/)
    }
  })

  it('web experimental channel turns node capabilities on', () => {
    const dev = loadOpenBuildSurface({
      rootDir: root,
      mode: 'oss-x',
      env: { VITE_CHANNEL_ID: 'web-oss-x' },
    })
    assert.equal(dev.bundleId, '')
    assert.equal(dev.config.channelId, 'web-oss-x')
    assert.equal(dev.capabilities['node.hosted'], 'on')
    assert.equal(dev.capabilities['node.mine'], 'on')
    assert.equal(dev.capabilities['lan.rooms'], 'on')
    assert.equal(dev.capabilities['cast.display'], 'on')
    assert.equal(dev.capabilities['nearby.transfer'], 'on')
    assert.equal(dev.cloud.cloudProvider, 'none')
  })

  it('a known open shipping profile uses its host bundle', () => {
    const surface = loadOpenBuildSurface({
      rootDir: root,
      mode: 'android',
      env: { VITE_CHANNEL_ID: 'android-oss-sideload' },
    })
    assert.equal(surface.bundleId, 'full-oss')
    assert.equal(surface.config.channelId, 'android-oss-sideload')
    assert.equal(surface.capabilities['node.mine'], 'off')
  })

  it('plain dev bake without the assembly checkout has no preview channel', () => {
    assert.throws(
      () => loadOpenBuildSurface({ rootDir: root, mode: 'development', env: {}, assemblyRoot: null }),
      /android-oss-release/,
    )
  })

  it('kernel boot injects an empty map', () => {
    const kernel = loadOpenBuildSurface({ rootDir: root, mode: 'development', env: {}, kernelBoot: true })
    assert.equal(kernel.bundleId, 'kernel')
    assert.deepEqual(kernel.capabilities, {})
    assert.equal(kernel.config.channelId, '')
  })

  it('refuses a channel cell that disagrees with the open plugin catalog', () => {
    const plugins = new Map([
      ['byok', { id: 'byok', distribution: 'open', provides: ['ai.byok'] }],
    ])
    const surface = {
      localeFallback: 'en',
      localeGate: 'off',
      desktopDownloadUrl: '',
      homeDockVoice: 'on',
      cloudRegion: 'global',
      cloudProvider: 'none',
      preferOfficial: 'own',
    }
    assert.throws(
      () => capabilityTableForChannel({
        id: 'demo',
        distribution: 'open',
        region: 'oss-x',
        plugins: [],
        capabilities: { 'module.voxel': 'on' },
        ...surface,
      }, new Map()),
      /module\.voxel is on in the channel file and off/,
    )
    assert.throws(
      () => capabilityTableForChannel({
        id: 'demo',
        distribution: 'open',
        region: 'oss',
        plugins: ['byok'],
        capabilities: { 'ai.byok': 'off' },
        ...surface,
      }, plugins),
      /ai\.byok is off in the channel file and on from the open plugin catalog/,
    )
  })

  describe('derived capability table', () => {
    const surface = {
      localeFallback: 'en',
      localeGate: 'off',
      desktopDownloadUrl: '',
      homeDockVoice: 'on',
      cloudRegion: 'global',
      cloudProvider: 'none',
      preferOfficial: 'own',
    }
    const plugins = new Map([
      ['byok', { id: 'byok', distribution: 'open', provides: ['ai.byok'] }],
      ['draw', { id: 'draw', distribution: 'open', provides: ['module.draw'] }],
    ])
    const base = { id: 'demo', distribution: 'open', region: 'oss', ...surface }

    it('derives the table from the plugin list when the channel has no capabilities field', () => {
      const table = capabilityTableForChannel({ ...base, plugins: ['byok'] }, plugins)
      assert.equal(table['ai.byok'], 'on')
      assert.equal(table['module.draw'], 'off')
      assert.equal(table['module.voxel'], 'off')
      assert.equal(table['home.dockVoice'], 'on')
    })

    it('accepts a snapshot that matches the derived table', () => {
      const table = capabilityTableForChannel({
        ...base,
        plugins: ['byok'],
        capabilities: { 'ai.byok': 'on', 'module.draw': 'off' },
      }, plugins)
      assert.equal(table['ai.byok'], 'on')
    })

    it('throws when a snapshot entry disagrees with the derived table', () => {
      assert.throws(
        () => capabilityTableForChannel({
          ...base,
          plugins: ['byok'],
          capabilities: { 'ai.byok': 'on', 'module.draw': 'on' },
        }, plugins),
        /demo module\.draw is on in the channel file and off from the open plugin catalog/,
      )
    })

    it('throws when a plugin-provided capability is missing from the snapshot', () => {
      assert.throws(
        () => capabilityTableForChannel({
          ...base,
          plugins: ['byok', 'draw'],
          capabilities: { 'ai.byok': 'on' },
        }, plugins),
        /demo capabilities snapshot has no entry for module\.draw/,
      )
    })
  })

  it('uses the open preview when the tree has no assembly root', async () => {
    const parent = mkdtempSync(join(tmpdir(), 'open-surface-'))
    const tree = join(parent, 'tree')
    mkdirSync(join(tree, 'channels'), { recursive: true })
    writeFileSync(join(tree, 'channel-site.json'), JSON.stringify({
      publicSiteOrigin: 'https://example.test',
      legalPaths: {},
    }))
    writeFileSync(join(tree, 'channels/android-oss-release.json'), JSON.stringify({
      id: 'android-oss-release',
      distribution: 'open',
      platform: 'android',
      region: 'oss',
      tier: 'release',
      channel: 'release',
      legalPack: 'en',
      updatePrefix: '',
      plugins: [],
      capabilities: {},
      localeFallback: 'en',
      localeGate: 'off',
      desktopDownloadUrl: '',
      homeDockVoice: 'on',
      cloudRegion: 'global',
      cloudProvider: 'none',
      preferOfficial: 'own',
    }))
    try {
      const dev = await loadBuildSurface({
        rootDir: tree,
        mode: 'development',
        env: {},
        assemblyRoot: null,
      })
      assert.equal(dev.config.channelId, 'android-oss-release')
      assert.equal(dev.config.publicSiteOrigin, 'https://example.test')
      assert.equal(dev.capabilities['home.dockVoice'], 'on')
    } finally {
      rmSync(parent, { recursive: true, force: true })
    }
  })
})

describe('community Vite boundary', () => {
  it('removes hosted settings after Vite merges env files, preserving independent plugin settings', async () => {
    const { communityBoundary, communityEnv } = await import('./community-build.mjs')
    const env = {
      VITE_CLOUD_API_BASE: 'https://process-marker.invalid',
      VITE_CLOUD_SUPABASE_ANON_KEY: 'test-marker',
      VITE_DIAGNOSTICS_FEEDBACK_URL: 'https://file-marker.invalid',
      VITE_PREFER_OFFICIAL_CLOUD: 'cloud',
      VITE_MY_PLUGIN: 'local',
    }
    const config = { env: { ...env } }
    communityBoundary(root, []).configResolved(config)
    assert.deepEqual(config.env, { VITE_MY_PLUGIN: 'local' })
    assert.deepEqual(communityEnv(env), config.env)
    assert.equal(env.VITE_PREFER_OFFICIAL_CLOUD, 'cloud')
  })

  it('rejects direct hosted client and assembly imports without rejecting public adapters', async () => {
    const { communityBoundary } = await import('./community-build.mjs')
    const privateRoot = join(root, 'private-fixture')
    const plugin = communityBoundary(root, [privateRoot])
    for (const file of ['src/lib/cloud/commercial/index.ts?import', 'private-fixture/service.ts']) {
      assert.throws(() => plugin.load(join(root, file)), /cannot load private module/)
    }
    for (const file of ['src/lib/cloud/stub.ts', 'private-fixture-extra/provider.ts']) {
      assert.equal(plugin.load(join(root, file)), undefined)
    }
  })
})
