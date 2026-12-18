/**
 * Scaffold a plugin directory. The new directory is the only edit;
 * channel manifests stay untouched until a channel opts in.
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { loadChannels } from './contract.mjs'
import { PLUGIN_ROOT_MARKER, loadAllPlugins, readRootMarker } from './plugin-roots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')
/**
 * @param {string} rootDir
 * @param {string} id
 * @param {string} [template]
 * @param {{ external?: boolean }} [opts] external roots import the host through `sepzok-plugin-api`
 */
export function scaffoldPlugin(rootDir, id, template = 'capability', opts = {}) {
  const hostApi = opts.external ? 'sepzok-plugin-api' : '../../../packages/plugin-api/src/index.ts'
  if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error('usage: node packages/plugin-tools/new.mjs <id> [capability|provider|data]')
  }
  const dir = join(rootDir, 'plugins', id)
  if (existsSync(dir)) throw new Error(`${id} already exists`)
  const provides = template === 'data' ? [] : [`${id.replaceAll('-', '.')}`]
  const manifest = {
    id,
    apiVersion: '1',
    distribution: 'open',
    status: 'active',
    delivery: 'compiled',
    storeSafe: true,
    license: 'MIT',
    provides,
    exclusive: template === 'provider',
    stub: template === 'provider',
  }
  if (!manifest.exclusive) delete manifest.exclusive
  if (!manifest.stub) delete manifest.stub
  mkdirSync(join(dir, 'web'), { recursive: true })
  mkdirSync(join(dir, 'test'), { recursive: true })
  writeFileSync(join(dir, 'plugin.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  writeFileSync(join(dir, 'api.json'), `${JSON.stringify({ methods: [{ name: 'ping', caller: 'host' }], events: [] }, null, 2)}\n`)
  writeFileSync(join(dir, 'web/index.ts'), `import { definePlugin, type PluginManifest } from '${hostApi}'

const manifest = ${JSON.stringify(manifest, null, 2)} satisfies PluginManifest

export const plugin = definePlugin({
  manifest,
  api: { methods: [{ name: 'ping', caller: 'host' }], events: [] },
  async call(method) {
    return { id: manifest.id, method }
  },
})
`)
  writeFileSync(join(dir, 'test/plugin.test.ts'), `import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost } from '${hostApi}'
import { plugin } from '../web/index.ts'

test('${id} answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('${id}', 'ping', {}), { id: '${id}', method: 'ping' })
  host.remove('${id}')
  await assert.rejects(() => host.call('${id}', 'ping', {}), /not installed/)
})
`)
  writeFileSync(join(dir, 'README.md'), `# ${id}\n\n插件目录。渠道清单把它列进去之后才会进安装包。\n`)
  return dir
}

/**
 * Scaffold a plugin inside an external plugin root. Creates the root when missing,
 * writes the marker file when absent, and writes one sample channel when the root
 * has none. Ids already declared by any discovered root are rejected before any write.
 * @param {string} outDir absolute path
 * @param {string} id
 * @param {string} [template]
 */
export function scaffoldExternalPlugin(outDir, id, template = 'capability') {
  if (!outDir || !isAbsolute(outDir)) {
    throw new Error('--out must be an absolute path')
  }
  if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error('usage: node packages/plugin-tools/new.mjs <id> [capability|provider|data] [--out <absolute dir>]')
  }
  const known = loadAllPlugins()
  if (known.has(id)) {
    throw new Error(`${id} is already declared by ${known.get(id).dir}`)
  }
  mkdirSync(outDir, { recursive: true })
  const markerPath = join(outDir, PLUGIN_ROOT_MARKER)
  if (!existsSync(markerPath)) {
    writeFileSync(markerPath, `${JSON.stringify({ apiVersion: '1', tier: 'open' }, null, 2)}\n`)
  }
  readRootMarker(outDir)
  const dir = scaffoldPlugin(outDir, id, template, { external: true })
  const written = JSON.parse(readFileSync(join(dir, 'plugin.json'), 'utf8'))
  const channelDir = join(outDir, 'channels')
  if (loadChannels(channelDir).length === 0) {
    mkdirSync(channelDir, { recursive: true })
    const channel = {
      id: `${id}-sample`,
      platform: 'web',
      region: 'oss',
      tier: 'oss',
      channel: 'sideload',
      applicationId: null,
      versionSuffix: '',
      distribution: 'open',
      plugins: [id],
      legalPack: 'en',
      localeFallback: 'zh-CN',
      localeGate: 'off',
      desktopDownloadUrl: '',
      homeDockVoice: 'off',
      cloudRegion: 'cn',
      cloudProvider: 'none',
      preferOfficial: 'own',
      capabilities: Object.fromEntries((written.provides || []).map((cap) => [cap, 'on'])),
    }
    writeFileSync(join(channelDir, `${id}-sample.json`), `${JSON.stringify(channel, null, 2)}\n`)
  }
  return dir
}

/**
 * Write the generated host bundle indexes for the external root so that
 * `plugin:check` finds them. Tracked files of the open and assembly checkouts
 * come out byte-identical.
 * @param {string} outDir absolute path of the external root
 */
export function generateExternalRoot(outDir) {
  const listed = String(process.env.SEPZOK_PLUGIN_ROOTS ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
  const roots = listed.includes(outDir) ? listed : [...listed, outDir]
  const run = spawnSync(process.execPath, [join(here, 'write-generated.mjs')], {
    cwd: root,
    env: { ...process.env, SEPZOK_PLUGIN_ROOTS: roots.join(',') },
    encoding: 'utf8',
  })
  if (run.status !== 0) {
    throw new Error(`write-generated failed for ${outDir}\n${run.stderr || run.stdout}`)
  }
}

function parseArgs(argv) {
  const args = [...argv]
  let out = null
  const at = args.indexOf('--out')
  if (at >= 0) {
    out = args[at + 1]
    if (out === undefined || out.startsWith('--')) throw new Error('--out needs a directory')
    args.splice(at, 2)
  }
  return { id: args[0], template: args[1] || 'capability', out }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const { id, template, out } = parseArgs(process.argv.slice(2))
    const dir =
      out === null ? scaffoldPlugin(root, id, template) : scaffoldExternalPlugin(out, id, template)
    console.log(dir)
    if (out !== null) {
      generateExternalRoot(out)
      console.log('')
      console.log('下一步：让外部根生效并检查')
      console.log(`  SEPZOK_PLUGIN_ROOTS=${out} npm run plugin:roots`)
      console.log(`  SEPZOK_PLUGIN_ROOTS=${out} npm run plugin:check`)
    }
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    process.exit(1)
  }
}
