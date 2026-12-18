import { channelCheckout } from './lib/test-channel-checkout.mjs'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  documentsFromChannels,
  externalAndroidDocument,
  externalAndroidDrift,
  openAndroidChannels,
  openGeneratedDocuments,
  stableJson,
} from './android-channel-build.mjs'
import { androidModuleMap, checkPluginContract } from './check.mjs'
import { PLUGIN_ROOT_MARKER, PLUGIN_ROOTS_ENV } from './plugin-roots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')
const EXT_ID = 'ext-sample'
const CHANNEL_ID = 'test-ext-oss-x'
const KOTLIN_ENTRY = 'app.sepzok.plugin.extsample.ExtSamplePlugin'

/** A minimal external root: marker, one plugin with an Android module and its Kotlin source. */
function makeExternalRoot(base, pluginId = EXT_ID) {
  const dir = join(base, `ext-${pluginId}`)
  const pluginDir = join(dir, 'plugins', pluginId)
  mkdirSync(join(pluginDir, 'android/src/main/kotlin/app/sepzok/plugin/extsample'), { recursive: true })
  writeFileSync(join(dir, PLUGIN_ROOT_MARKER), JSON.stringify({ apiVersion: '1', name: 'fixture', tier: 'open' }))
  writeFileSync(
    join(pluginDir, 'plugin.json'),
    JSON.stringify({
      apiVersion: '1',
      status: 'active',
      delivery: 'compiled',
      storeSafe: true,
      license: 'MIT',
      provides: [],
      id: pluginId,
      distribution: 'open',
      slots: [],
      androidPackage: 'app.sepzok.plugin.extsample',
      androidEntry: KOTLIN_ENTRY,
      platforms: ['android'],
    }),
  )
  writeFileSync(join(pluginDir, 'android/build.gradle.kts'), 'plugins { id("com.android.library") }\n')
  writeFileSync(
    join(pluginDir, 'android/src/main/kotlin/app/sepzok/plugin/extsample/ExtSamplePlugin.kt'),
    'package app.sepzok.plugin.extsample\n\nobject ExtSamplePlugin { fun register(host: Any?) {} }\n',
  )
  return dir
}

/** A real external Android channel file: region oss-x, one flavor, names the plugin list given. */
function externalChannel(overrides = {}) {
  return {
    id: CHANNEL_ID,
    platform: 'android',
    region: 'oss-x',
    tier: 'oss',
    distribution: 'open',
    applicationId: 'com.example.ext.oss.x',
    legalPack: 'en',
    updatePrefix: '',
    launcherGlyph: null,
    localeFallback: 'en',
    localeGate: 'off',
    desktopDownloadUrl: '',
    homeDockVoice: 'on',
    cloudRegion: 'global',
    cloudProvider: 'none',
    preferOfficial: 'own',
    gradleFlavors: ['full'],
    plugins: [EXT_ID],
    ...overrides,
  }
}

function writeChannel(externalDir, channel) {
  mkdirSync(join(externalDir, 'channels'), { recursive: true })
  writeFileSync(join(externalDir, 'channels', `${channel.id}.json`), JSON.stringify(channel, null, 2))
}

/** Runs `fn` with SEPZOK_PLUGIN_ROOTS set to `value`, restoring the previous value after. */
function withPluginRoots(value, fn) {
  const previous = process.env[PLUGIN_ROOTS_ENV]
  process.env[PLUGIN_ROOTS_ENV] = value
  try {
    return fn()
  } finally {
    if (previous === undefined) delete process.env[PLUGIN_ROOTS_ENV]
    else process.env[PLUGIN_ROOTS_ENV] = previous
  }
}

/** Main-checkout and assembly git status, so any write into either tree shows up. */
function gitStatus(dir) {
  return execFileSync('git', ['-C', dir, 'status', '--porcelain'], { encoding: 'utf8' })
}

function assemblyDir() {
  const raw = process.env.SEPZOK_ASSEMBLY_ROOT
  return raw && raw.trim() && existsSync(raw.trim()) ? raw.trim() : null
}

function statusSnapshot() {
  const assembly = assemblyDir()
  return { open: gitStatus(root), assembly: assembly ? gitStatus(assembly) : null }
}

/** The CLI in a child process, with the external root set and no assembly root unless `assembly` is given. */
function runCli(args, external, { assembly = false } = {}) {
  const env = { ...process.env, [PLUGIN_ROOTS_ENV]: external }
  delete env.SEPZOK_ASSEMBLY_ROOT
  const base = dirname(external)
  const checkout = channelCheckout(base, root, assembly ? assemblyDir() : null)
  if (assembly && assemblyDir()) env.SEPZOK_ASSEMBLY_ROOT = join(base, 'assembly')
  const cli = join(checkout, 'packages/plugin-tools/android-external.mjs')
  return spawnSync(process.execPath, [cli, ...args], { cwd: checkout, env, encoding: 'utf8' })
}

test('the external document names the plugin with its projectDir and carries only the claimed flavor', () => {
  const base = mkdtempSync(join(tmpdir(), 'external-android-'))
  try {
    const external = makeExternalRoot(base)
    writeChannel(external, externalChannel({ plugins: [EXT_ID] }))
    const file = withPluginRoots(external, () => {
      const moduleMap = androidModuleMap({ openRoot: root, assemblyRoot: null })
      assert.deepEqual(moduleMap.errors, [])
      assert.ok(moduleMap.expected[EXT_ID], 'external plugin is in the module map')
      return externalAndroidDocument({ openRoot: root, assemblyRoot: null }, moduleMap.expected, CHANNEL_ID)
    })
    assert.equal(file.path, join(external, 'generated/android', `channel-build-${CHANNEL_ID}.json`))
    const doc = file.document
    assert.equal(doc.region, 'oss-x')
    const row = doc.plugins[EXT_ID]
    assert.ok(row, 'channel that names the plugin carries it')
    assert.deepEqual(row.channels, [CHANNEL_ID])
    assert.equal(row.register, `${KOTLIN_ENTRY}.register(host)`)
    const expectedDir = join(realpathSync(external), 'plugins', EXT_ID, 'android')
    assert.equal(resolve(join(root, 'apps/mobile-shell/android'), row.projectDir), expectedDir)
    assert.ok(row.projectDir.startsWith('../'), row.projectDir)
    assert.equal(doc.distributions.full.applicationId, 'com.example.ext.oss.x')
    for (const flavor of ['store', 'dev']) {
      const row = doc.distributions[flavor]
      if (!row) continue
      assert.equal(row.applicationId.startsWith('com.example.ext'), false, `unclaimed ${flavor} keeps the open row`)
    }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('the open channel documents are byte-identical with and without an external root', () => {
  const base = mkdtempSync(join(tmpdir(), 'external-android-open-'))
  try {
    const external = makeExternalRoot(base)
    writeChannel(external, externalChannel())
    const without = withPluginRoots('', () => {
      const moduleMap = androidModuleMap({ openRoot: root, assemblyRoot: null }).expected
      const files = openGeneratedDocuments(root, moduleMap)
      const base = files.find((file) => file.path.endsWith('/channel-build.json'))
      const doc = JSON.parse(base.text)
      assert.ok(doc.testPlugins['create-video'], 'the host tests need the mounted video plugin')
      assert.equal(doc.plugins['create-video'], undefined, 'test dependencies must not ship')
      return files
    })
    const withExternal = withPluginRoots(external, () => {
      const moduleMap = androidModuleMap({ openRoot: root, assemblyRoot: null }).expected
      assert.ok(moduleMap[EXT_ID], 'the external module is discovered in this run')
      return openGeneratedDocuments(root, moduleMap)
    })
    assert.deepEqual(withExternal, without)
    for (const doc of withExternal) {
      assert.equal(doc.text.includes(EXT_ID), false, `${doc.path} names no external plugin`)
      assert.equal(doc.text.includes(CHANNEL_ID), false, `${doc.path} names no external channel`)
    }
    assert.ok(openAndroidChannels(root).length > 0)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('external open channels retain only open capabilities with or without a snapshot', () => {
  const base = mkdtempSync(join(tmpdir(), 'external-android-tiers-'))
  try {
    const roots = ['open', 'commercial', 'staging'].map((tier) => {
      const id = tier === 'open' ? EXT_ID : `fixture-${tier}`
      const dir = makeExternalRoot(base, id)
      writeFileSync(join(dir, PLUGIN_ROOT_MARKER), JSON.stringify({ apiVersion: '1', name: id, tier }))
      const path = join(dir, 'plugins', id, 'plugin.json')
      const manifest = JSON.parse(readFileSync(path, 'utf8'))
      writeFileSync(path, JSON.stringify({ ...manifest, distribution: tier, provides: [`fixture.${tier}`] }))
      return dir
    })
    withPluginRoots(roots.join(','), () => {
      const documentFor = (channel) => documentsFromChannels(
        { openRoot: root, assemblyRoot: null }, {}, [channel], { external: true },
      )[0].document.distributions.full.capabilities
      const snapshot = { 'fixture.open': 'on', 'fixture.commercial': 'off', 'fixture.staging': 'off' }
      for (const channel of [externalChannel(), externalChannel({ capabilities: snapshot })]) {
        const caps = documentFor(channel)
        assert.equal(caps['fixture.open'], 'on')
        assert.equal(Object.hasOwn(caps, 'fixture.commercial'), false)
        assert.equal(Object.hasOwn(caps, 'fixture.staging'), false)
      }
      assert.throws(() => documentFor(externalChannel({
        capabilities: { ...snapshot, 'fixture.commercial': 'on' },
      })), /enables unknown capability fixture\.commercial/)
    })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('a channel that does not name the plugin leaves it out of the document', () => {
  const base = mkdtempSync(join(tmpdir(), 'external-android-listed-'))
  try {
    const external = makeExternalRoot(base)
    writeChannel(external, externalChannel({ plugins: [] }))
    const file = withPluginRoots(external, () => {
      const moduleMap = androidModuleMap({ openRoot: root, assemblyRoot: null })
      assert.ok(moduleMap.expected[EXT_ID], 'discovery still finds the plugin')
      return externalAndroidDocument({ openRoot: root, assemblyRoot: null }, moduleMap.expected, CHANNEL_ID)
    })
    assert.equal(Object.prototype.hasOwnProperty.call(file.document.plugins, EXT_ID), false)
    assert.equal(JSON.stringify(file.document).includes(EXT_ID), false)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('an external channel without gradleFlavors or with a commercial region is rejected', () => {
  const base = mkdtempSync(join(tmpdir(), 'external-android-contract-'))
  try {
    const noFlavor = makeExternalRoot(base, 'ext-noflavor')
    const { gradleFlavors: _drop, ...withoutFlavors } = externalChannel({ id: 'test-noflavor' })
    writeChannel(noFlavor, withoutFlavors)
    withPluginRoots(noFlavor, () => {
      const moduleMap = androidModuleMap({ openRoot: root, assemblyRoot: null }).expected
      assert.throws(
        () => externalAndroidDocument({ openRoot: root, assemblyRoot: null }, moduleMap, 'test-noflavor'),
        /gradleFlavors/,
      )
    })
    const commercial = makeExternalRoot(base, 'ext-commercial')
    writeChannel(commercial, externalChannel({ id: 'test-cn', region: 'cn' }))
    withPluginRoots(commercial, () => {
      const moduleMap = androidModuleMap({ openRoot: root, assemblyRoot: null }).expected
      assert.throws(
        () => externalAndroidDocument({ openRoot: root, assemblyRoot: null }, moduleMap, 'test-cn'),
        /external channels build only oss or oss-x/,
      )
    })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('an external plugin with an id already in the open tree fails', () => {
  const base = mkdtempSync(join(tmpdir(), 'external-android-dup-'))
  try {
    const external = makeExternalRoot(base, 'capture-consent')
    withPluginRoots(external, () => {
      assert.throws(
        () => androidModuleMap({ openRoot: root, assemblyRoot: null }),
        /capture-consent is declared in two roots/,
      )
    })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('the CLI writes the document, --check passes, and --check fails once the file is edited', () => {
  const base = mkdtempSync(join(tmpdir(), 'external-android-cli-'))
  try {
    const external = makeExternalRoot(base)
    writeChannel(external, externalChannel())
    const checkout = channelCheckout(base, root)
    const beforeCheckout = gitStatus(checkout)
    const before = statusSnapshot()
    const written = runCli([CHANNEL_ID, '--write-only'], external)
    assert.equal(written.status, 0, written.stderr)
    const path = join(external, 'generated/android', `channel-build-${CHANNEL_ID}.json`)
    assert.ok(existsSync(path), 'document written under the external root')
    assert.equal(JSON.parse(readFileSync(path, 'utf8')).plugins[EXT_ID].channels[0], CHANNEL_ID)

    const clean = runCli([CHANNEL_ID, '--check'], external)
    assert.equal(clean.status, 0, clean.stderr)

    writeFileSync(path, `${readFileSync(path, 'utf8')}\n// edited\n`)
    const drifted = runCli([CHANNEL_ID, '--check'], external)
    assert.notEqual(drifted.status, 0)
    assert.match(drifted.stderr, /channel build drift .*channel-build-test-ext-oss-x\.json; run npm run android:external -- test-ext-oss-x --write-only/)

    const unknown = runCli(['no-such-channel', '--write-only'], external)
    assert.notEqual(unknown.status, 0)
    assert.match(unknown.stderr, /external Android channels found: test-ext-oss-x/)
    assert.equal(gitStatus(checkout), beforeCheckout)
    assert.deepEqual(statusSnapshot(), before)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('the CLI behaves the same with an assembly root present', () => {
  if (!assemblyDir()) return
  const base = mkdtempSync(join(tmpdir(), 'external-android-asm-'))
  try {
    const external = makeExternalRoot(base)
    writeChannel(external, externalChannel())
    const written = runCli([CHANNEL_ID, '--write-only'], external, { assembly: true })
    assert.equal(written.status, 0, written.stderr)
    const checked = runCli([CHANNEL_ID, '--check'], external, { assembly: true })
    assert.equal(checked.status, 0, checked.stderr)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('building and drift-checking the external document leaves the open and assembly git status unchanged', () => {
  const before = statusSnapshot()
  const base = mkdtempSync(join(tmpdir(), 'external-android-git-'))
  try {
    const external = makeExternalRoot(base)
    writeChannel(external, externalChannel())
    withPluginRoots(external, () => {
      const moduleMap = androidModuleMap({ openRoot: root, assemblyRoot: null }).expected
      externalAndroidDocument({ openRoot: root, assemblyRoot: null }, moduleMap, CHANNEL_ID)
      // Nothing is written yet, so the one drift line is the missing document.
      assert.equal(externalAndroidDrift({ openRoot: root, assemblyRoot: null }, moduleMap).length, 1)
    })
    assert.deepEqual(statusSnapshot(), before)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('check reports an external Android channel without its document, and passes once it is written', async () => {
  const base = mkdtempSync(join(tmpdir(), 'external-android-check-'))
  try {
    const external = makeExternalRoot(base)
    writeChannel(external, externalChannel())
    const roots = { openRoot: channelCheckout(base, root), assemblyRoot: null }
    await withPluginRootsAsync(external, async () => {
      const missing = await checkPluginContract(roots)
      assert.ok(
        missing.some((line) => line.includes(`run npm run android:external -- ${CHANNEL_ID} --write-only`)),
        missing.join('\n'),
      )
      const written = runCli([CHANNEL_ID, '--write-only'], external)
      assert.equal(written.status, 0, written.stderr)
      // Web-side bundle lines for the same channel are a separate pipeline; only the Android document is asserted here.
      const after = await checkPluginContract(roots)
      assert.equal(after.some((line) => line.includes('android:external')), false, after.join('\n'))
    })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

async function withPluginRootsAsync(value, fn) {
  const previous = process.env[PLUGIN_ROOTS_ENV]
  process.env[PLUGIN_ROOTS_ENV] = value
  try {
    return await fn()
  } finally {
    if (previous === undefined) delete process.env[PLUGIN_ROOTS_ENV]
    else process.env[PLUGIN_ROOTS_ENV] = previous
  }
}

test('stableJson is what the document files hold', () => {
  assert.equal(stableJson({ a: 1 }), '{\n  "a": 1\n}\n')
})
