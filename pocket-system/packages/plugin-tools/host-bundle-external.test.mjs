import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  ASSEMBLY_BUNDLE_DIR,
  resolveHostBundleFile,
  externalBundleFiles,
  externalHostBundles,
  hostBundleErrors,
  hostBundlePlan,
  externalBundleOnlyErrors,
  writeExternalBundleOnly,
  writeHostBundles,
} from './host-bundle-index.mjs'
import { loadAllPlugins } from './plugin-roots.mjs'

const MARKER = 'sepzok-plugins.json'

function writeText(path, text) {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
}

function writeJson(path, value) {
  writeText(path, JSON.stringify(value, null, 2))
}

/**
 * The open tree is a fixture, not the real repository. It sits in its own parent so
 * external roots placed in a separate parent are never found by sibling discovery.
 */
function makeOpenTree(parent) {
  const open = join(parent, 'open')
  writeText(join(open, 'package.json'), '{"name":"open"}')
  writeText(join(open, 'src/lib/capability/hostPlugins.assembled.ts'), 'export {}\n')
  writeText(join(open, 'src/lib/capability/hostPlugins.order.json'), '[]\n')
  mkdirSync(join(open, 'plugins'), { recursive: true })
  mkdirSync(join(open, 'channels'), { recursive: true })
  return open
}

/** External root with one plugin (host unit + capability module) and one channel listing it. */
function makeExternalRoot(parent, { pluginId = 'ext-demo', channelId = 'ext-chan', listed = [pluginId] } = {}) {
  const ext = join(parent, 'ext')
  writeJson(join(ext, MARKER), { apiVersion: '1', name: 'ext' })
  writeJson(join(ext, 'plugins', pluginId, 'plugin.json'), { apiVersion: '1', id: pluginId, provides: [] })
  writeText(
    join(ext, 'plugins', pluginId, 'web/host-units', 'ext-demo-unit.ts'),
    'export const hostPlugin = { id: "ext-demo-unit" }\nexport const hostRegistration = {}\n',
  )
  writeText(
    join(ext, 'plugins', pluginId, 'web/capability-modules.ts'),
    'export const capabilityModules = []\n',
  )
  writeJson(join(ext, 'channels', `${channelId}.json`), {
    id: channelId,
    platform: 'android',
    region: 'oss',
    tier: 'full',
    distribution: 'open',
    plugins: listed,
  })
  return ext
}

function hash(path) {
  return existsSync(path) ? createHash('sha256').update(readFileSync(path)).digest('hex') : 'absent'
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

/** Every open-tree file the generator may write, listed by path. */
function openOutputs(open) {
  return [
    'src/lib/capability/registrars.assembled.ts',
    'src/lib/capability/modules/pluginCapabilityRows.assembled.ts',
    'src/lib/capability/pluginRouteRows.assembled.ts',
    'src/lib/capability/hostPlugins.assembled.ts',
  ].map((rel) => join(open, rel))
}

test('external channel writes its own host bundle into the external generated dir', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-bundle-'))
  const extParent = mkdtempSync(join(tmpdir(), 'ext-root-'))
  try {
    const open = makeOpenTree(parent)
    const ext = makeExternalRoot(extParent)
    withEnv(ext, () => {
      writeHostBundles(open, null, [])
      const files = externalBundleFiles('ext-chan', { openRoot: open })
      assert.equal(files.host, join(ext, 'generated/host-bundles/hostPlugins.bundle-ext-chan.generated.ts'))
      const host = readFileSync(files.host, 'utf8')
      assert.match(host, /ext-demo\/web\/host-units\/ext-demo-unit\.ts/)
      assert.match(host, /BUNDLED_CHANNEL_PLUGINS: readonly string\[\] \| null = \["ext-demo"\]/)
      const rows = readFileSync(files.capabilityRows, 'utf8')
      assert.match(rows, /ext-demo\/web\/capability-modules\.ts/)
      assert.ok(existsSync(files.registrars))
      assert.ok(existsSync(files.routeRows))
      assert.deepEqual(hostBundleErrors(open, null, []), [])
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(extParent, { recursive: true, force: true })
  }
})

test('adding external roots leaves the open generated outputs byte-identical', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-bundle-'))
  const extParent = mkdtempSync(join(tmpdir(), 'ext-root-'))
  try {
    const open = makeOpenTree(parent)
    withEnv(undefined, () => writeHostBundles(open, null, []))
    const before = openOutputs(open).map(hash)
    const ext = makeExternalRoot(extParent)
    withEnv(ext, () => writeHostBundles(open, null, []))
    assert.deepEqual(openOutputs(open).map(hash), before)
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(extParent, { recursive: true, force: true })
  }
})

test('adding external roots leaves the assembly dev index byte-identical', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-bundle-'))
  const extParent = mkdtempSync(join(tmpdir(), 'ext-root-'))
  try {
    const open = makeOpenTree(parent)
    const assembly = join(parent, 'assembly')
    mkdirSync(join(assembly, 'plugins'), { recursive: true })
    const devIndex = join(assembly, 'generated/host-bundles/hostPlugins.dev.ts')
    withEnv(undefined, () => writeHostBundles(open, assembly, []))
    assert.ok(existsSync(devIndex))
    const before = hash(devIndex)
    const ext = makeExternalRoot(extParent)
    withEnv(ext, () => writeHostBundles(open, assembly, []))
    assert.equal(hash(devIndex), before)
    assert.doesNotMatch(readFileSync(devIndex, 'utf8'), /ext-demo/)
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(extParent, { recursive: true, force: true })
  }
})

test('a plugin id declared in two roots throws', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-bundle-'))
  const extParent = mkdtempSync(join(tmpdir(), 'ext-root-'))
  const extParent2 = mkdtempSync(join(tmpdir(), 'ext-root2-'))
  try {
    const open = makeOpenTree(parent)
    const ext = makeExternalRoot(extParent)
    const ext2 = makeExternalRoot(extParent2, { channelId: 'ext-chan-two' })
    assert.notEqual(ext, ext2)
    withEnv(`${ext},${ext2}`, () => {
      assert.throws(() => loadAllPlugins({ openRoot: open, assemblyRoot: null }), /declared in two roots/)
      assert.throws(() => hostBundlePlan(open, null, []), /declared/)
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(extParent, { recursive: true, force: true })
    rmSync(extParent2, { recursive: true, force: true })
  }
})

test('an external channel id that equals a shipping bundle id throws', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-bundle-'))
  const extParent = mkdtempSync(join(tmpdir(), 'ext-root-'))
  try {
    const open = makeOpenTree(parent)
    const ext = makeExternalRoot(extParent, { channelId: 'full-oss' })
    withEnv(ext, () => {
      assert.throws(() => externalHostBundles({ openRoot: open, assemblyRoot: null }), /shipping host bundle id/)
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(extParent, { recursive: true, force: true })
  }
})

test('sibling shipping channel catalog without assembly is skipped, not thrown', () => {
  const { parent, open } = (() => {
    const parent = mkdtempSync(join(tmpdir(), 'ext-sib-'))
    return { parent, open: makeOpenTree(parent) }
  })()
  try {
    const sibling = join(parent, 'regional-channel-fixture')
    writeJson(join(sibling, MARKER), { apiVersion: '1', tier: 'commercial', name: 'regional-channel-fixture' })
    writeJson(join(sibling, 'channels/macos-cn.json'), {
      id: 'macos-cn',
      platform: 'macos',
      region: 'cn',
      plugins: [],
    })
    writeJson(join(sibling, 'channels/ext-only.json'), {
      id: 'ext-only-sib',
      platform: 'android',
      region: 'oss',
      plugins: [],
    })
    const bundles = externalHostBundles({ openRoot: open, assemblyRoot: null, env: {} })
    assert.equal(
      bundles.some((row) => row.id === 'macos-cn'),
      false,
    )
    assert.equal(
      bundles.some((row) => row.id === 'ext-only-sib'),
      true,
    )
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('removing the plugin from the channel drops it from the regenerated bundle', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-bundle-'))
  const extParent = mkdtempSync(join(tmpdir(), 'ext-root-'))
  try {
    const open = makeOpenTree(parent)
    const ext = makeExternalRoot(extParent)
    withEnv(ext, () => {
      writeHostBundles(open, null, [])
      const host = externalBundleFiles('ext-chan', { openRoot: open }).host
      assert.match(readFileSync(host, 'utf8'), /ext-demo-unit/)
      writeJson(join(ext, 'channels/ext-chan.json'), {
        id: 'ext-chan',
        platform: 'android',
        region: 'oss',
        tier: 'full',
        distribution: 'open',
        plugins: [],
      })
      writeHostBundles(open, null, [])
      const after = readFileSync(host, 'utf8')
      assert.doesNotMatch(after, /ext-demo-unit/)
      assert.match(after, /BUNDLED_CHANNEL_PLUGINS: readonly string\[\] \| null = \[\]/)
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(extParent, { recursive: true, force: true })
  }
})

test('a drifted external bundle is reported by the check', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-bundle-'))
  const extParent = mkdtempSync(join(tmpdir(), 'ext-root-'))
  try {
    const open = makeOpenTree(parent)
    const ext = makeExternalRoot(extParent)
    withEnv(ext, () => {
      writeHostBundles(open, null, [])
      writeText(externalBundleFiles('ext-chan', { openRoot: open }).host, '// edited\n')
      const errors = hostBundleErrors(open, null, [])
      assert.ok(errors.some((line) => line.includes('hostPlugins.bundle-ext-chan') && line.includes('drifted')), errors.join('\n'))
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(extParent, { recursive: true, force: true })
  }
})

test('a tree without the shipping catalog writes and checks only the external bundles', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-only-'))
  const extParent = mkdtempSync(join(tmpdir(), 'ext-only-root-'))
  try {
    const open = makeOpenTree(parent)
    const ext = makeExternalRoot(extParent)
    withEnv(ext, () => {
      assert.ok(externalBundleOnlyErrors(open, null).length > 0, 'missing files are reported')
      assert.equal(writeExternalBundleOnly(open, null), 4)
      assert.deepEqual(externalBundleOnlyErrors(open, null), [])
      const files = externalBundleFiles('ext-chan', { openRoot: open })
      writeFileSync(files.host, `${readFileSync(files.host, 'utf8')}// drift\n`)
      assert.match(externalBundleOnlyErrors(open, null).join('\n'), /drifted/)
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(extParent, { recursive: true, force: true })
  }
})

test('a commercial generated file cannot shadow a public host bundle', () => {
  const parent = mkdtempSync(join(tmpdir(), 'bundle-scope-'))
  try {
    const open = makeOpenTree(parent)
    const sibling = join(parent, 'regional-channel-fixture')
    const name = 'hostPlugins.assembled.ts'
    const logical = join('src/lib/capability', name)
    const shadow = join(sibling, ASSEMBLY_BUNDLE_DIR, name)
    writeJson(join(sibling, MARKER), { apiVersion: '1', tier: 'commercial', name: 'paid' })
    writeText(shadow, 'export const commercial = true')
    assert.equal(resolveHostBundleFile(open, logical, null), join(open, logical))
    assert.equal(resolveHostBundleFile(open, logical, join(parent, 'assembly')), shadow)
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})
