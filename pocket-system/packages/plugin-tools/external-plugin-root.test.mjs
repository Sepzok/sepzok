import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadChannels, loadPlugins, validateChannel, validatePlugin } from './contract.mjs'
import { PLUGIN_ROOTS_ENV, loadAllPlugins } from './plugin-roots.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const EXAMPLE_ID = 'dsh-sepzok-node'
const EXAMPLE_ROOT = join(repoRoot, 'examples/plugin-roots', 'sepzok-node-dsh')
const EXAMPLE_DIR = join(EXAMPLE_ROOT, 'plugins', EXAMPLE_ID)
const EXPERIMENTAL_CHANNEL = 'android-oss-x-sideload'

const example = JSON.parse(readFileSync(join(EXAMPLE_DIR, 'plugin.json'), 'utf8'))
const corePlugins = loadPlugins(join(repoRoot, 'plugins'))

function withExample() {
  const map = new Map(corePlugins)
  map.set(example.id, { ...example, dir: EXAMPLE_DIR })
  return map
}

test('example plugin.json validates against core plugins', () => {
  assert.equal(example.id, EXAMPLE_ID)
  assert.deepEqual(validatePlugin(example, withExample()), [])
})

test('experimental channel validates with the example and fails without node-hosted', () => {
  const channel = loadChannels(join(repoRoot, 'channels')).find((c) => c.id === EXPERIMENTAL_CHANNEL)
  assert.ok(channel)
  const withPlugin = { ...channel, plugins: [...channel.plugins, EXAMPLE_ID] }
  assert.deepEqual(validateChannel(withPlugin, withExample()), [])

  const withoutHosted = {
    ...withPlugin,
    plugins: withPlugin.plugins.filter((id) => id !== 'node-hosted'),
  }
  const errors = validateChannel(withoutHosted, withExample())
  assert.equal(errors.includes(`${EXPERIMENTAL_CHANNEL} ${EXAMPLE_ID} requires node-hosted`), true)
})

function assertChannelExcludesExample(channels) {
  for (const channel of channels) {
    assert.equal((channel.plugins || []).includes(EXAMPLE_ID), false, channel.id)
  }
}

test('discovery finds the external root from SEPZOK_PLUGIN_ROOTS and only then', () => {
  const base = mkdtempSync(join(tmpdir(), 'ext-root-discovery-'))
  const open = join(base, 'open')
  const external = join(base, 'elsewhere', 'ext')
  mkdirSync(join(open, 'plugins'), { recursive: true })
  mkdirSync(join(external, 'plugins', EXAMPLE_ID), { recursive: true })
  writeFileSync(join(external, 'sepzok-plugins.json'), JSON.stringify({ apiVersion: '1', name: 'fixture' }))
  writeFileSync(join(external, 'plugins', EXAMPLE_ID, 'plugin.json'), readFileSync(join(EXAMPLE_DIR, 'plugin.json')))
  const previous = process.env[PLUGIN_ROOTS_ENV]
  try {
    process.env[PLUGIN_ROOTS_ENV] = external
    const found = loadAllPlugins({ openRoot: open, assemblyRoot: null })
    assert.equal(found.has(EXAMPLE_ID), true)
    assert.equal(found.get(EXAMPLE_ID).dir, join(external, 'plugins', EXAMPLE_ID))
    delete process.env[PLUGIN_ROOTS_ENV]
    assert.equal(loadAllPlugins({ openRoot: open, assemblyRoot: null }).has(EXAMPLE_ID), false)
  } finally {
    if (previous === undefined) delete process.env[PLUGIN_ROOTS_ENV]
    else process.env[PLUGIN_ROOTS_ENV] = previous
    rmSync(base, { recursive: true, force: true })
  }
})

test('real channels do not include the example plugin', () => {
  assertChannelExcludesExample(loadChannels(join(repoRoot, 'channels')))
})

const assemblyRoot = process.env.SEPZOK_ASSEMBLY_ROOT
const assemblyConfigured = Boolean(assemblyRoot) && existsSync(assemblyRoot)

test(
  'assembly channels do not include the example plugin',
  { skip: assemblyConfigured ? false : 'SEPZOK_ASSEMBLY_ROOT is not set' },
  () => {
    assertChannelExcludesExample(loadChannels(join(assemblyRoot, 'channels')))
  },
)

test('example matches the real DSH plugin', () => {
  const cordis = join(repoRoot, 'apps/dsh-sepzok-saas/cordis.patch.yml')
  assert.equal(existsSync(cordis), true)
  assert.equal(readFileSync(cordis, 'utf8').includes('sepzok-dsh-saas'), true)
})
