import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  bridgeMethodErrors,
  kernelImportErrors,
  surfaceErrors,
} from './check.mjs'
import { resolveAssemblyRoot } from './assembly-root.mjs'
import { kernelMentionReport, literalIdPattern, mentionPattern } from './guards/kernel-mentions.mjs'
import { centralRegistryReport } from './guards/central-registry.mjs'
import { pluginWebSizeReport } from './guards/plugin-web-size.mjs'
import { planCountLower } from './guards/ratchet.mjs'
import { loadManifestRecords, wordsFromManifests } from './guards/terms.mjs'
import { speechPackSourceErrors, speechPackSourceErrorsInText } from './guards/speech-pack-source.mjs'
import { regionDefaultErrors, regionDefaultErrorsInText } from './guards/region-defaults.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const assemblyRoot = resolveAssemblyRoot()

test('mention words are derived from manifests', () => {
  const words = wordsFromManifests([
    {
      id: 'ondevice-engine-zzuniq',
      preset: {
        providerId: 'byok_zzuniq',
        name: 'Zzuniq',
        models: ['zzuniq-flash'],
        defaultModel: 'zzuniq-flash',
        aliases: { 'zzuniq-old': 'zzuniq-flash' },
      },
    },
    { id: 'ads-network-netfixture', slots: ['ads.network'] },
    { id: 'create-game-assets' },
    { id: 'ondevice-engine-shared' },
    { id: 'ondevice-model-shared' },
    { id: 'location' },
    {
      id: 'ai-preset-anthropic',
      preset: { name: 'Anthropic', providerId: 'byok_anthropic', models: ['claude-sonnet'] },
    },
    { id: 'ai-protocol-anthropic' },
  ])
  assert.ok(words.literal.includes('ondevice-engine-zzuniq'))
  assert.ok(words.boundary.includes('zzuniq'))
  assert.ok(words.boundary.includes('zzuniq-flash'))
  assert.ok(words.boundary.includes('zzuniq-old'))
  assert.ok(words.boundary.includes('byok_zzuniq'))
  assert.ok(words.boundary.includes('netfixture'))
  assert.ok(words.boundary.includes('anthropic'))
  assert.ok(words.literal.includes('ondevice-engine-shared'))
  assert.ok(words.literal.includes('ondevice-model-shared'))
  assert.equal(words.boundary.includes('shared'), false)
  assert.equal(words.boundary.includes('assets'), false)
  assert.equal(words.boundary.includes('engine'), false)
  assert.equal(words.boundary.includes('ondevice'), false)
  assert.equal(words.boundary.includes('network'), false)
  assert.equal(words.boundary.includes('location'), false)
  assert.ok(words.literal.includes('location'))
  assert.equal(words.boundary.includes('vendor-hand-list'), false)
})

test('qwen matches a trailing number and vendor does not match padVendor', () => {
  const qwen = mentionPattern('qwen')
  assert.match('qwen35', qwen)
  assert.match("id: 'qwen35'", qwen)
  assert.doesNotMatch('ONDEVICE_MODEL_QWEN35_08B', mentionPattern('qwen35'))
  assert.doesNotMatch('padVendor', mentionPattern('vendor'))
  assert.match('Vendor.init', mentionPattern('vendor'))
  assert.doesNotMatch('layout', mentionPattern('laya'))
  assert.match("'location'", literalIdPattern('location'))
  assert.match('"sync"', literalIdPattern('sync'))
  assert.match('`ime`', literalIdPattern('ime'))
  assert.doesNotMatch('window.location', literalIdPattern('location'))
  assert.doesNotMatch('settings.sync.now', literalIdPattern('sync'))
})

test('quoted single-word ids count and bare words do not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-literal-'))
  mkdirSync(join(dir, 'plugins/location'), { recursive: true })
  mkdirSync(join(dir, 'plugins/sync'), { recursive: true })
  mkdirSync(join(dir, 'plugins/ondevice-model-qwen'), { recursive: true })
  mkdirSync(join(dir, 'plugins/ondevice-engine-zznew'), { recursive: true })
  mkdirSync(join(dir, 'docs/plugin-contract'), { recursive: true })
  mkdirSync(join(dir, 'src'), { recursive: true })
  writeFileSync(join(dir, 'plugins/location/plugin.json'), JSON.stringify({ id: 'location' }))
  writeFileSync(join(dir, 'plugins/sync/plugin.json'), JSON.stringify({ id: 'sync' }))
  writeFileSync(
    join(dir, 'plugins/ondevice-model-qwen/plugin.json'),
    JSON.stringify({ id: 'ondevice-model-qwen' }),
  )
  writeFileSync(
    join(dir, 'plugins/ondevice-engine-zznew/plugin.json'),
    JSON.stringify({ id: 'ondevice-engine-zznew' }),
  )
  writeFileSync(
    join(dir, 'src/app.ts'),
    [
      'export const href = window.location.href',
      'export const row = settings.sync.now',
      "export const place = 'location'",
      'export const channel = "sync"',
      'export const model = qwen35',
      'export const fresh = zznew',
      '',
    ].join('\n'),
  )
  try {
    const report = kernelMentionReport({ openRoot: dir, assemblyRoot: join(dir, 'no-assembly') })
    const text = report.errors.join('\n')
    assert.match(text, /location 1 > 0/)
    assert.match(text, /src\/app\.ts:3/)
    assert.equal(text.includes('src/app.ts:1'), false)
    assert.match(text, /sync 1 > 0/)
    assert.match(text, /src\/app\.ts:4/)
    assert.equal(text.includes('src/app.ts:2'), false)
    assert.match(text, /qwen 1 > 0/)
    assert.match(text, /zznew 1 > 0/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/** External root at base/elsewhere/ext (not a sibling of the open repo), reached only via env. */
function externalMentionFixture() {
  const base = mkdtempSync(join(tmpdir(), 'plugin-terms-'))
  const dir = join(base, 'open')
  const external = join(base, 'elsewhere', 'ext')
  mkdirSync(join(dir, 'plugins/ondevice-engine-zzuniq'), { recursive: true })
  mkdirSync(join(external, 'plugins/ads-network-netfixture'), { recursive: true })
  writeFileSync(
    join(dir, 'plugins/ondevice-engine-zzuniq/plugin.json'),
    JSON.stringify({ id: 'ondevice-engine-zzuniq' }),
  )
  writeFileSync(join(external, 'sepzok-plugins.json'), JSON.stringify({ apiVersion: '1', name: 'fixture' }))
  writeFileSync(
    join(external, 'plugins/ads-network-netfixture/plugin.json'),
    JSON.stringify({ id: 'ads-network-netfixture', slots: ['ads.network'] }),
  )
  return { base, dir, external }
}

test('external plugin roots from SEPZOK_PLUGIN_ROOTS feed the mention words', () => {
  const { base, dir, external } = externalMentionFixture()
  const previous = process.env.SEPZOK_PLUGIN_ROOTS
  try {
    process.env.SEPZOK_PLUGIN_ROOTS = external
    const words = wordsFromManifests(loadManifestRecords(dir, join(dir, 'no-assembly')))
    assert.ok(words.boundary.includes('zzuniq'))
    assert.ok(words.boundary.includes('netfixture'))
  } finally {
    if (previous === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
    else process.env.SEPZOK_PLUGIN_ROOTS = previous
    rmSync(base, { recursive: true, force: true })
  }
})

test('a kernel mention of an external plugin word fails the guard', () => {
  const { base, dir, external } = externalMentionFixture()
  const previous = process.env.SEPZOK_PLUGIN_ROOTS
  try {
    mkdirSync(join(dir, 'src'), { recursive: true })
    writeFileSync(join(dir, 'src/pay.ts'), 'export const net = netfixture\n')
    process.env.SEPZOK_PLUGIN_ROOTS = external
    const withExternal = kernelMentionReport({ openRoot: dir, assemblyRoot: null })
    assert.ok(withExternal.errors.some((error) => error.includes('netfixture') && error.includes('src/pay.ts:1')))
    delete process.env.SEPZOK_PLUGIN_ROOTS
    const without = kernelMentionReport({ openRoot: dir, assemblyRoot: null })
    assert.deepEqual(without.errors, [])
  } finally {
    if (previous === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
    else process.env.SEPZOK_PLUGIN_ROOTS = previous
    rmSync(base, { recursive: true, force: true })
  }
})

test('a missing SEPZOK_PLUGIN_ROOTS entry fails instead of being skipped', () => {
  const { base, dir } = externalMentionFixture()
  const previous = process.env.SEPZOK_PLUGIN_ROOTS
  try {
    process.env.SEPZOK_PLUGIN_ROOTS = join(base, 'does-not-exist')
    assert.throws(
      () => loadManifestRecords(dir, join(dir, 'no-assembly')),
      /SEPZOK_PLUGIN_ROOTS entry does not exist/,
    )
  } finally {
    if (previous === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
    else process.env.SEPZOK_PLUGIN_ROOTS = previous
    rmSync(base, { recursive: true, force: true })
  }
})

function fixtureRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-mentions-'))
  mkdirSync(join(dir, 'plugins/ondevice-engine-zzuniq'), { recursive: true })
  mkdirSync(join(dir, 'docs/plugin-contract'), { recursive: true })
  mkdirSync(join(dir, 'src/lib/i18n/locales'), { recursive: true })
  mkdirSync(join(dir, 'src/lib/studio/fixtures'), { recursive: true })
  mkdirSync(join(dir, 'src/lib/presets'), { recursive: true })
  mkdirSync(join(dir, 'src/lib/agent/platform-examples'), { recursive: true })
  mkdirSync(join(dir, 'src/lib/credits'), { recursive: true })
  mkdirSync(join(dir, 'src/lib/capability/commercial-host-units'), { recursive: true })
  writeFileSync(
    join(dir, 'plugins/ondevice-engine-zzuniq/plugin.json'),
    JSON.stringify({ id: 'ondevice-engine-zzuniq' }),
  )
  const samples = {
    'src/app.ts': "export const name = 'zzuniq'\n",
    'src/note.ts': '// zzuniq only in a comment\nexport const ok = 1\n',
    'src/app.test.ts': "export const name = 'zzuniq'\n",
    'src/app.generated.ts': "export const name = 'zzuniq'\n",
    'src/app.assembled.ts': "export const name = 'zzuniq'\n",
    'src/lib/i18n/locales/zh.ts': "export const name = 'zzuniq'\n",
    'src/lib/studio/fixtures/sample.ts': "export const name = 'zzuniq'\n",
    'src/lib/presets/sample.ts': "export const name = 'zzuniq'\n",
    'src/lib/agent/platform-examples/sample.ts': "export const name = 'zzuniq'\n",
    'src/lib/credits/sample.ts': "export const name = 'zzuniq'\n",
    'src/lib/capability/commercial-host-units/sample.ts': "export const name = 'zzuniq'\n",
  }
  for (const [rel, text] of Object.entries(samples)) writeFileSync(join(dir, rel), text)
  return dir
}

test('a kernel mention fails with file and line', () => {
  const dir = fixtureRepo()
  try {
    const report = kernelMentionReport({ openRoot: dir, assemblyRoot: join(dir, 'no-assembly') })
    assert.equal(report.hints.length, 0)
    assert.ok(report.errors.some((error) => error.includes('zzuniq 1 > 0')))
    assert.ok(report.errors.some((error) => error.includes('src/app.ts:1')))
    assert.equal(report.errors.some((error) => error.includes('src/note.ts')), false)
    assert.equal(report.errors.some((error) => error.includes('app.test.ts')), false)
    assert.equal(report.errors.some((error) => error.includes('generated')), false)
    assert.equal(report.errors.some((error) => error.includes('assembled')), false)
    assert.equal(report.errors.some((error) => error.includes('locales')), false)
    assert.equal(report.errors.some((error) => error.includes('fixtures')), false)
    assert.equal(report.errors.some((error) => error.includes('presets')), false)
    assert.equal(report.errors.some((error) => error.includes('platform-examples')), false)
    assert.equal(report.errors.some((error) => error.includes('credits')), false)
    assert.equal(report.errors.some((error) => error.includes('commercial-host-units')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('ratchet --lower writes downward and refuses an increase', () => {
  const lowered = planCountLower({ alpha: 1, beta: 0 }, { alpha: 3, beta: 2, gamma: 1 })
  assert.equal(lowered.ok, true)
  assert.deepEqual(lowered.next, { alpha: 1 })
  assert.deepEqual(lowered.diff, ['alpha 3 -> 1', 'beta 2 -> 0', 'gamma 1 -> 0'])
  const raised = planCountLower({ alpha: 4 }, { alpha: 3 })
  assert.equal(raised.ok, false)
  assert.match(raised.raised.join('\n'), /alpha 4 > 3/)
})

test('this tree has no kernel mention of any open plugin', () => {
  const report = kernelMentionReport({ openRoot: repoRoot, assemblyRoot: null })
  assert.deepEqual(report.errors, [])
})

test('this tree has no kernel mention of any open or assembly plugin', { skip: !assemblyRoot }, () => {
  const report = kernelMentionReport({ openRoot: repoRoot, assemblyRoot })
  assert.deepEqual(report.errors, [])
})

function registryRepo(extraKind = '') {
  const dir = mkdtempSync(join(tmpdir(), 'central-registry-'))
  mkdirSync(join(dir, 'packages/plugin-tools'), { recursive: true })
  mkdirSync(join(dir, 'src/lib/capability'), { recursive: true })
  mkdirSync(join(dir, 'docs/plugin-contract'), { recursive: true })
  mkdirSync(join(dir, 'src/lib/capability/kernel-host-units'), { recursive: true })
  writeFileSync(join(dir, 'src/lib/capability/kernel-host-units/alpha.ts'), 'export const hostPlugin = {}\n')
  writeFileSync(
    join(dir, 'src/lib/capability/hostSpaces.ts'),
    'export const HOST_SPACES = {\n  alpha: \'a\',\n}\n',
  )
  writeFileSync(
    join(dir, 'src/lib/capability/hostPluginTypes.ts'),
    `export type HostPluginKind =\n  | 'alpha'\n${extraKind}export type HostLayer = 'L0'\nexport interface HostPlugin {\n  id: string\n  // note?: string\n  fiberId?: string\n}\n`,
  )
  writeFileSync(
    join(dir, 'src/lib/capability/context.ts'),
    'export interface HostRuntimeInput {\n  fiberState: (id: string) => string\n  connections: Array<{\n    id?: string\n  }>\n}\n',
  )
  writeFileSync(
    join(dir, 'docs/plugin-contract/central-registry-count.json'),
    '{\n  "hostPluginKindMembers": 1,\n  "hostPluginOptionalFields": 1,\n  "hostRuntimeInputFields": 2,\n  "hostSpacesKeys": 1,\n  "kernelHostPlugins": 1\n}\n',
  )
  return dir
}

test('central registry growth fails with file and line', () => {
  const dir = registryRepo("  | 'beta'\n")
  try {
    const report = centralRegistryReport({ openRoot: dir })
    assert.ok(report.errors.some((error) => error.includes('hostPluginKindMembers 2 > baseline 1')))
    assert.ok(report.errors.some((error) => error.includes('hostPluginTypes.ts:3:beta')))
    assert.equal(report.errors.some((error) => error.includes('kernelHostPlugins')), false)
    assert.equal(report.errors.some((error) => error.includes('id?:')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('central registry counts ignore comments and nested fields', () => {
  const dir = registryRepo()
  try {
    const report = centralRegistryReport({ openRoot: dir })
    assert.deepEqual(report.errors, [])
    assert.equal(report.current.kernelHostPlugins, 1)
    assert.equal(report.current.hostPluginOptionalFields, 1)
    assert.equal(report.current.hostRuntimeInputFields, 2)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a smaller central registry passes and asks to lower the baseline', () => {
  const dir = registryRepo()
  writeFileSync(
    join(dir, 'docs/plugin-contract/central-registry-count.json'),
    '{\n  "hostPluginKindMembers": 2,\n  "hostPluginOptionalFields": 1,\n  "hostRuntimeInputFields": 2,\n  "hostSpacesKeys": 1,\n  "kernelHostPlugins": 1\n}\n',
  )
  try {
    const report = centralRegistryReport({ openRoot: dir })
    assert.deepEqual(report.errors, [])
    assert.match(report.hints.join('\n'), /hostPluginKindMembers 1 < 基线 2/)
    assert.match(report.hints.join('\n'), /请降低基线/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a declaration that moved to a generated module counts as zero handwritten', () => {
  const dir = registryRepo()
  writeFileSync(
    join(dir, 'src/lib/capability/hostSpaces.ts'),
    "export { HOST_SPACES } from './hostSpaces.generated.ts'\n",
  )
  writeFileSync(
    join(dir, 'src/lib/capability/hostPluginTypes.ts'),
    "import type { HostPluginKind } from './centralRegistry.generated.ts'\nexport interface HostPlugin {\n  id: string\n  fiberId?: string\n}\n",
  )
  try {
    const report = centralRegistryReport({ openRoot: dir })
    assert.deepEqual(report.errors, [])
    assert.equal(report.current.hostSpacesKeys, 0)
    assert.equal(report.current.hostPluginKindMembers, 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a declaration that vanished without a generated source still fails', () => {
  const dir = registryRepo()
  writeFileSync(join(dir, 'src/lib/capability/hostSpaces.ts'), 'export const OTHER = 1\n')
  try {
    const report = centralRegistryReport({ openRoot: dir })
    assert.ok(report.errors.some((error) => error.includes('declaration missing')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('this tree matches the central registry baseline', () => {
  const report = centralRegistryReport({ openRoot: repoRoot })
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.hints, [])
})

function writeTree(files) {
  const dir = mkdtempSync(join(tmpdir(), 'guard-neg-'))
  for (const [rel, text] of Object.entries(files)) {
    const full = join(dir, rel)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, text)
  }
  return dir
}

test('a plugin may import the kernel', () => {
  const dir = writeTree({
    'plugins/bad/web/page.ts': "import { hidden } from '../../../src/lib/not-a-public-type.ts'\n",
    'src/lib/not-a-public-type.ts': 'export const hidden = 1\n',
  })
  try {
    const errors = kernelImportErrors(dir)
    assert.deepEqual(errors, [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a public-surface export change without the report fails', () => {
  const dir = writeTree({
    'packages/plugin-api/src/index.ts': 'export function alpha() {}\nexport function beta() {}\n',
    'packages/plugin-api/src/points.ts': "export const points = [{ id: 'alpha' }]\n",
    'docs/plugin-contract/public-surface.json': `${JSON.stringify({ exports: ['alpha'], extensionPoints: ['alpha'] }, null, 2)}\n`,
  })
  try {
    const errors = surfaceErrors(dir)
    assert.equal(errors.length, 1)
    assert.match(errors[0], /public surface report drifted/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/**
 * External root (reached only via SEPZOK_PLUGIN_ROOTS) holding the given plugins.
 * @param {Record<string, { manifest: Record<string, unknown>, webText?: string }>} plugins
 */
function webBytesReport(plugins) {
  const base = mkdtempSync(join(tmpdir(), 'plugin-webcap-'))
  const dir = join(base, 'open')
  const external = join(base, 'elsewhere', 'ext')
  mkdirSync(dir, { recursive: true })
  mkdirSync(external, { recursive: true })
  writeFileSync(join(external, 'sepzok-plugins.json'), JSON.stringify({ apiVersion: '1', name: 'fixture' }))
  for (const [id, { manifest, webText }] of Object.entries(plugins)) {
    mkdirSync(join(external, 'plugins', id, 'web'), { recursive: true })
    writeFileSync(join(external, 'plugins', id, 'plugin.json'), JSON.stringify({ id, apiVersion: '1', ...manifest }))
    if (webText !== undefined) writeFileSync(join(external, 'plugins', id, 'web', 'page.ts'), webText)
  }
  const previous = process.env.SEPZOK_PLUGIN_ROOTS
  try {
    process.env.SEPZOK_PLUGIN_ROOTS = external
    return pluginWebSizeReport({ openRoot: dir, assemblyRoot: null })
  } finally {
    if (previous === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
    else process.env.SEPZOK_PLUGIN_ROOTS = previous
    rmSync(base, { recursive: true, force: true })
  }
}

const WIDE_SOURCE = `export const page = '${'x'.repeat(400)}'\n`

test('a plugin web tree over its declared webBytesMax fails with id, size and limit', () => {
  const report = webBytesReport({
    wide: { manifest: { webBytesMax: 100 }, webText: WIDE_SOURCE },
  })
  assert.equal(report.errors.length, 1)
  assert.match(report.errors[0], /^wide web tree is \d+ bytes, over webBytesMax 100$/)
})

test('a plugin web tree within its declared webBytesMax passes', () => {
  const report = webBytesReport({
    small: { manifest: { webBytesMax: 100000 }, webText: WIDE_SOURCE },
  })
  assert.deepEqual(report.errors, [])
  assert.ok(report.measured.small > 0)
})

test('a plugin without webBytesMax is not measured', () => {
  const report = webBytesReport({
    free: { manifest: {}, webText: WIDE_SOURCE },
  })
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.measured, {})
})

test('a webBytesMax that is not a positive integer fails', () => {
  const report = webBytesReport({
    zero: { manifest: { webBytesMax: 0 }, webText: WIDE_SOURCE },
    fraction: { manifest: { webBytesMax: 1.5 }, webText: WIDE_SOURCE },
    text: { manifest: { webBytesMax: '10' }, webText: WIDE_SOURCE },
  })
  assert.equal(report.errors.length, 3)
  assert.match(report.errors.join('\n'), /zero webBytesMax must be a positive integer of bytes, got 0/)
  assert.match(report.errors.join('\n'), /fraction webBytesMax must be a positive integer of bytes, got 1\.5/)
  assert.match(report.errors.join('\n'), /text webBytesMax must be a positive integer of bytes, got "10"/)
})

test('this tree honours every declared webBytesMax', () => {
  const report = pluginWebSizeReport({ openRoot: repoRoot, assemblyRoot })
  assert.deepEqual(report.errors, [])
})

test('a speech pack URL chosen by region is an error', () => {
  const fallback = `
    export function resolveSpeechPackDownloadUrl(pack, region) {
      const cn = pack.urlCn
      const intl = pack.urlIntl
      if (region === 'cn') {
        if (cn) return { url: cn }
        if (intl) return { url: intl }
      }
    }
  `
  const errors = speechPackSourceErrorsInText(
    'plugins/ondevice-engine-sherpa/web/ondevice/packs.ts',
    fallback,
  )
  assert.ok(errors.some((line) => line.includes('urlCn')))
  assert.ok(errors.some((line) => line.includes('urlIntl')))
  const regionDefault = `export function getCloudRegion() { return r === 'global' ? 'global' : 'cn' }`
  const regionErrors = speechPackSourceErrorsInText('src/lib/cloud/commercial-core.ts', regionDefault)
  assert.ok(regionErrors.some((line) => line.includes('global else cn')))
})

test('the kernel speech source and cloud region have no region fallback', () => {
  assert.deepEqual(speechPackSourceErrors(repoRoot), [])
})

test('a build script that selects a retired channel variable or defaults region to cn fails', () => {
  const retired = ['POCKET', 'SHIPPING', 'REGION'].join('_')
  const dir = mkdtempSync(join(tmpdir(), 'region-default-'))
  const scripts = join(dir, 'scripts')
  mkdirSync(scripts)
  writeFileSync(join(scripts, 'bad.sh'), `echo ${retired}\nMODE=\${MODE:-cn}\n`)
  try {
    const planted = regionDefaultErrors(dir)
    assert.ok(planted.some((line) => line.includes('retired channel selector')))
    assert.ok(planted.some((line) => line.includes('region default')))
    assert.deepEqual(regionDefaultErrorsInText('scripts/ok.sh', 'export VITE_CHANNEL_ID="$1"\n'), [])
    assert.deepEqual(regionDefaultErrors(repoRoot), [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('one new PocketBridge JavascriptInterface fails', () => {
  const rel = 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt'
  const dir = writeTree({
    [rel]: '@JavascriptInterface\nfun one() {}\n@JavascriptInterface\nfun two() {}\n',
    'docs/plugin-contract/bridge-method-count.json': '{"pocketBridge":1}\n',
  })
  try {
    const errors = bridgeMethodErrors(dir)
    assert.deepEqual(errors, ['PocketBridge JavascriptInterface count grew from 1 to 2'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
