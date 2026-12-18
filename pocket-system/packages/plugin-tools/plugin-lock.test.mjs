import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { validateChannel, validatePlugin } from './contract.mjs'
import { writeHostBundles } from './host-bundle-index.mjs'
import { runExternalAndroid } from './android-external.mjs'
import { distributionTierErrors, pluginLockCommitErrors, readPluginLock } from './plugin-lock.mjs'
import { loadAllPlugins, loadPluginsByRoot, pluginRoots } from './plugin-roots.mjs'

function writeJson(path, value) {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`)
}

function writeText(path, text) {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
}

function plugin(root, id, distribution, extra = {}) {
  writeJson(join(root, 'plugins', id, 'plugin.json'), {
    apiVersion: '1',
    id,
    provides: [],
    distribution,
    ...extra,
  })
}

function marker(root, tier) {
  writeJson(join(root, 'sepzok-plugins.json'), { apiVersion: '1', tier })
}

function channel(root, id, distribution, plugins) {
  writeJson(join(root, 'channels', `${id}.json`), { id, distribution, plugins })
}

function makeOpen(parent) {
  const open = join(parent, 'open')
  writeText(join(open, 'package.json'), '{"name":"open"}\n')
  writeText(join(open, 'src/lib/capability/hostPlugins.assembled.ts'), 'export {}\n')
  writeText(join(open, 'src/lib/capability/hostPlugins.order.json'), '[]\n')
  mkdirSync(join(open, 'plugins'), { recursive: true })
  mkdirSync(join(open, 'channels'), { recursive: true })
  return open
}

function withEnv(value, fn) {
  const prior = process.env.SEPZOK_PLUGIN_ROOTS
  if (value === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
  else process.env.SEPZOK_PLUGIN_ROOTS = value
  try {
    return fn()
  } finally {
    if (prior === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
    else process.env.SEPZOK_PLUGIN_ROOTS = prior
  }
}

function hash(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

test('a commercial channel names open, staging, and commercial plugins through one lock', () => {
  const parent = mkdtempSync(join(tmpdir(), 'lock-mix-'))
  const repos = mkdtempSync(join(tmpdir(), 'lock-mix-repos-'))
  try {
    const open = makeOpen(parent)
    const channelRoot = join(repos, 'channel')
    const openRepo = join(repos, 'open-plugins')
    const stagingRepo = join(repos, 'staging-plugins')
    const commercialRepo = join(repos, 'commercial-plugins')
    marker(channelRoot, 'commercial')
    marker(openRepo, 'open')
    marker(stagingRepo, 'staging')
    marker(commercialRepo, 'commercial')
    plugin(openRepo, 'alpha', 'open')
    plugin(stagingRepo, 'gamma', 'staging', { staging: { reason: '文案未清理', exit: '公开扫描通过后挪到开源仓' } })
    plugin(commercialRepo, 'beta', 'commercial')
    plugin(channelRoot, 'exclusive-cn', 'commercial')
    channel(channelRoot, 'android-cn', 'commercial', ['alpha', 'gamma', 'beta', 'exclusive-cn'])
    writeJson(join(channelRoot, 'sepzok-plugin-lock.json'), {
      apiVersion: '1',
      repos: [
        { tier: 'open', path: '../open-plugins' },
        { tier: 'staging', path: stagingRepo },
        { tier: 'commercial', path: '../commercial-plugins' },
      ],
    })
    withEnv(channelRoot, () => {
      const rows = pluginRoots({ openRoot: open, assemblyRoot: null, env: process.env })
      const locked = rows.filter((row) => row.via === 'lock').map((row) => row.tier).sort()
      assert.deepEqual(locked, ['commercial', 'open', 'staging'])
      const plugins = loadAllPlugins({ openRoot: open, assemblyRoot: null })
      assert.equal(plugins.has('alpha') && plugins.has('gamma') && plugins.has('beta'), true)
      assert.deepEqual(distributionTierErrors(loadPluginsByRoot({ openRoot: open, assemblyRoot: null })), [])
      const manifest = {
        ...JSON.parse(readFileSync(join(channelRoot, 'channels/android-cn.json'), 'utf8')),
        localeFallback: 'zh-CN',
        localeGate: 'off',
        desktopDownloadUrl: '',
        homeDockVoice: 'off',
        cloudRegion: 'cn',
        cloudProvider: 'none',
        preferOfficial: 'own',
      }
      assert.deepEqual(validateChannel(manifest, plugins), [])
      const openChannel = { ...manifest, id: 'web-oss', distribution: 'open' }
      const rejected = validateChannel(openChannel, plugins)
      assert.equal(rejected.some((line) => line.includes('staging plugin gamma')), true)
      assert.equal(rejected.some((line) => line.includes('commercial plugin beta')), true)
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(repos, { recursive: true, force: true })
  }
})

test('a plugin distribution that differs from its root tier fails', () => {
  const parent = mkdtempSync(join(tmpdir(), 'lock-tier-'))
  const repoParent = mkdtempSync(join(tmpdir(), 'lock-tier-repo-'))
  try {
    const open = makeOpen(parent)
    const repo = join(repoParent, 'repo')
    marker(repo, 'open')
    plugin(repo, 'beta', 'commercial')
    writeJson(join(open, 'sepzok-plugin-lock.json'), {
      apiVersion: '1',
      repos: [{ tier: 'open', path: repo }],
    })
    const errors = distributionTierErrors(loadPluginsByRoot({ openRoot: open, assemblyRoot: null, env: {} }))
    assert.equal(errors.some((line) => line.includes('beta') && line.includes('commercial') && line.includes('open')), true)
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(repoParent, { recursive: true, force: true })
  }
})

test('a lock tier that differs from the marker tier fails', () => {
  const parent = mkdtempSync(join(tmpdir(), 'lock-marker-'))
  const repoParent = mkdtempSync(join(tmpdir(), 'lock-marker-repo-'))
  try {
    const open = makeOpen(parent)
    const repo = join(repoParent, 'repo')
    marker(repo, 'commercial')
    writeJson(join(open, 'sepzok-plugin-lock.json'), {
      apiVersion: '1',
      repos: [{ tier: 'open', path: repo }],
    })
    assert.throws(
      () => pluginRoots({ openRoot: open, assemblyRoot: null, env: {} }),
      /marker tier commercial does not match lock tier open/,
    )
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(repoParent, { recursive: true, force: true })
  }
})

test('staging without an exit condition fails validation', () => {
  const pluginRow = {
    apiVersion: '1',
    id: 'soon',
    provides: [],
    distribution: 'staging',
    staging: { reason: '还不能公开' },
  }
  const errors = validatePlugin(pluginRow, new Map([['soon', pluginRow]]))
  assert.equal(errors.some((line) => line.includes('staging.exit')), true)
  const ready = {
    ...pluginRow,
    staging: { reason: '还不能公开', exit: '公开扫描通过后挪到开源仓' },
  }
  assert.deepEqual(validatePlugin(ready, new Map([['soon', ready]])), [])
  const openRow = { ...pluginRow, distribution: 'open', staging: { reason: 'x', exit: 'y' } }
  assert.equal(
    validatePlugin(openRow, new Map([['soon', openRow]])).some((line) => line.includes('only valid when distribution is staging')),
    true,
  )
})

test('channel build verification rejects a missing commit and a commit that is not HEAD', () => {
  const parent = mkdtempSync(join(tmpdir(), 'lock-commit-'))
  try {
    const open = makeOpen(parent)
    const repo = join(parent, 'repo')
    marker(repo, 'open')
    const git = (args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
    assert.equal(git(['init']).status, 0)
    assert.equal(git(['add', 'sepzok-plugins.json']).status, 0)
    assert.equal(
      git(['-c', 'user.email=dev@sepzok.com', '-c', 'user.name=Sepzok', 'commit', '-m', 'init']).status,
      0,
    )
    const head = git(['rev-parse', 'HEAD']).stdout.trim()
    writeJson(join(open, 'sepzok-plugin-lock.json'), {
      apiVersion: '1',
      repos: [{ tier: 'open', path: repo }],
    })
    const missing = pluginLockCommitErrors([open])
    assert.equal(missing.some((line) => line.includes('has no commit')), true)
    writeJson(join(open, 'sepzok-plugin-lock.json'), {
      apiVersion: '1',
      repos: [{ tier: 'open', path: repo, commit: '0'.repeat(40) }],
    })
    const mismatch = pluginLockCommitErrors([open])
    assert.equal(mismatch.some((line) => line.includes('does not match lock commit')), true)
    writeJson(join(open, 'sepzok-plugin-lock.json'), {
      apiVersion: '1',
      repos: [{ tier: 'open', path: repo, commit: head }],
    })
    assert.deepEqual(pluginLockCommitErrors([open]), [])
    assert.equal(readPluginLock(join(open, 'sepzok-plugin-lock.json')).repos[0].commit, head)
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('the external Android build rejects a lock commit that is not HEAD', () => {
  const parent = mkdtempSync(join(tmpdir(), 'lock-android-'))
  const repoParent = mkdtempSync(join(tmpdir(), 'lock-android-repo-'))
  try {
    const channelRoot = join(parent, 'channel')
    const repo = join(repoParent, 'repo')
    marker(channelRoot, 'open')
    marker(repo, 'open')
    const git = (args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
    assert.equal(git(['init']).status, 0)
    assert.equal(git(['add', 'sepzok-plugins.json']).status, 0)
    assert.equal(
      git(['-c', 'user.email=dev@sepzok.com', '-c', 'user.name=Sepzok', 'commit', '-m', 'init']).status,
      0,
    )
    writeJson(join(channelRoot, 'sepzok-plugin-lock.json'), {
      apiVersion: '1',
      repos: [{ tier: 'open', path: repo, commit: '0'.repeat(40) }],
    })
    withEnv(channelRoot, () => {
      assert.throws(() => runExternalAndroid(['unused-channel']), /does not match lock commit/)
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(repoParent, { recursive: true, force: true })
  }
})

test('loading a locked plugin root leaves the open generated files byte-identical', () => {
  const parent = mkdtempSync(join(tmpdir(), 'lock-bytes-'))
  const channelParent = mkdtempSync(join(tmpdir(), 'lock-bytes-channel-'))
  const pluginParent = mkdtempSync(join(tmpdir(), 'lock-bytes-plugin-'))
  try {
    const open = makeOpen(parent)
    const outputs = [
      'src/lib/capability/registrars.assembled.ts',
      'src/lib/capability/modules/pluginCapabilityRows.assembled.ts',
      'src/lib/capability/pluginRouteRows.assembled.ts',
      'src/lib/capability/hostPlugins.assembled.ts',
    ].map((rel) => join(open, rel))
    withEnv(undefined, () => writeHostBundles(open, null, []))
    const before = outputs.map(hash)
    const pluginRepo = join(pluginParent, 'plugins')
    const channelRoot = join(channelParent, 'channel')
    marker(pluginRepo, 'open')
    marker(channelRoot, 'open')
    writeText(
      join(pluginRepo, 'plugins/ext-demo/web/host-units/ext-demo-unit.ts'),
      'export const hostPlugin = { id: "ext-demo-unit" }\nexport const hostRegistration = {}\n',
    )
    writeJson(join(pluginRepo, 'plugins/ext-demo/plugin.json'), {
      apiVersion: '1',
      id: 'ext-demo',
      provides: [],
      distribution: 'open',
    })
    channel(channelRoot, 'ext-chan', 'open', ['ext-demo'])
    writeJson(join(channelRoot, 'sepzok-plugin-lock.json'), {
      apiVersion: '1',
      repos: [{ tier: 'open', path: pluginRepo }],
    })
    withEnv(channelRoot, () => {
      writeHostBundles(open, null, [])
      assert.deepEqual(outputs.map(hash), before)
      const bundle = readFileSync(
        join(channelRoot, 'generated/host-bundles/hostPlugins.bundle-ext-chan.generated.ts'),
        'utf8',
      )
      assert.match(bundle, /ext-demo-unit/)
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(channelParent, { recursive: true, force: true })
    rmSync(pluginParent, { recursive: true, force: true })
  }
})
