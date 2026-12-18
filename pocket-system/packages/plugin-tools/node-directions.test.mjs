import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadChannels, loadPlugins, validateChannel } from './contract.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const DIRECTION_IDS = ['node-mesh-compute', 'node-mesh-sensor', 'node-mesh-data', 'node-mesh-actions']
const EXPERIMENTAL_CHANNEL = 'android-oss-x-sideload'

const plugins = loadPlugins(join(repoRoot, 'plugins'))
const experimental = loadChannels(join(repoRoot, 'channels')).find(
  (channel) => channel.id === EXPERIMENTAL_CHANNEL,
)

function without(channel, dropped) {
  return { ...channel, plugins: channel.plugins.filter((id) => id !== dropped) }
}

test('experimental channel lists every direction plugin and validates', () => {
  assert.ok(experimental)
  for (const id of DIRECTION_IDS) assert.equal(experimental.plugins.includes(id), true, id)
  assert.deepEqual(validateChannel(experimental, plugins), [])
})

test('dropping any one direction plugin leaves the channel valid', () => {
  for (const dropped of DIRECTION_IDS) {
    const channel = without(experimental, dropped)
    assert.equal(channel.plugins.length, experimental.plugins.length - 1)
    assert.deepEqual(validateChannel(channel, plugins), [], `drop ${dropped}`)
    for (const other of DIRECTION_IDS.filter((id) => id !== dropped)) {
      assert.equal(channel.plugins.includes(other), true, `${other} kept when ${dropped} dropped`)
    }
  }
})

test('no plugin requires a direction plugin', () => {
  for (const [id, plugin] of plugins) {
    const needs = [...(plugin.requires || []), ...(plugin.requiresAny || [])]
    for (const dropped of DIRECTION_IDS) {
      assert.equal(needs.includes(dropped), false, `${id} requires ${dropped}`)
    }
  }
})

test('every direction plugin requires the node-mesh kernel', () => {
  for (const id of DIRECTION_IDS) {
    assert.deepEqual(plugins.get(id)?.requires, ['node-mesh'], id)
  }
  const channel = without(experimental, 'node-mesh')
  const errors = validateChannel(channel, plugins)
  for (const id of DIRECTION_IDS) {
    assert.equal(errors.includes(`${channel.id} ${id} requires node-mesh`), true, id)
  }
})

const registry = JSON.parse(
  readFileSync(join(repoRoot, 'plugins/node-mesh/web/capabilityKernel/registry-v2.json'), 'utf8'),
)

function rowsFrom(file, pattern) {
  const text = readFileSync(join(repoRoot, file), 'utf8')
  return [...text.matchAll(pattern)].map((match) => `${match[1]}:${match[2]}`)
}

test('verdict tables on every end list the same ids and share classes as registry-v2', () => {
  const expected = registry.rows.map((row) => `${row.id}:${row.shareClass}`)
  assert.ok(expected.length > 0)
  const kotlin = rowsFrom(
    'plugins/node-mesh/android/src/main/kotlin/app/sepzok/runtime/lan/generated/CapabilityRegistry.kt',
    /id = "([^"]+)",\s*shareClass = "([^"]+)"/g,
  )
  const swiftPhone = rowsFrom(
    'plugins/node-mesh/ios/CapabilityRegistry.swift',
    /id: "([^"]+)",\s*shareClass: "([^"]+)"/g,
  )
  const swiftMac = rowsFrom(
    'apps/macos-store/Sources/SepzokStoreReplica/CapabilityRegistry.swift',
    /id: "([^"]+)",\s*shareClass: "([^"]+)"/g,
  )
  assert.deepEqual(kotlin, expected)
  assert.deepEqual(swiftPhone, expected)
  assert.deepEqual(swiftMac, expected)
})

test('generated verdict tables match a fresh render', () => {
  execFileSync(process.execPath, ['scripts/gen-capability-registry.mjs', '--check'], {
    cwd: repoRoot,
    stdio: 'pipe',
  })
})
