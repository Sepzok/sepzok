import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from './assembly-root.mjs'
import { loadChannels } from './contract.mjs'

const NODE_PLUGIN_IDS = [
  'lan-core',
  'node-base',
  'node-nearby',
  'node-mine',
  'node-mesh',
  'node-mesh-compute',
  'node-mesh-sensor',
  'node-mesh-data',
  'node-mesh-actions',
  'node-linked',
  'node-hosted',
  'cast-display',
  'nearby-transfer',
]

// Android and web oss-x channels, except android-player-oss-x-sideload,
// include every node plugin. The player channel stays disjoint.
// ios-oss-x-sideload and macos-oss-x follow their shipping profiles and do not.
const REQUIRE_OSS_X_CLOSURE = true
const PLAYER_OSS_X = 'android-player-oss-x-sideload'
const APPLE_OSS_X = new Set(['ios-oss-x-sideload', 'macos-oss-x'])

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

function nodeChannelProblems(channels, requireOssXClosure) {
  const nodeIds = new Set(NODE_PLUGIN_IDS)
  /** @type {string[]} */
  const problems = []
  for (const channel of channels) {
    const id = String(channel.id)
    const plugins = Array.isArray(channel.plugins) ? channel.plugins : []
    if (!id.includes('oss-x')) {
      const overlap = plugins.filter((pluginId) => nodeIds.has(pluginId))
      if (overlap.length) problems.push(`${id} lists ${overlap.join(', ')}`)
      continue
    }
    if (!requireOssXClosure || id === PLAYER_OSS_X || APPLE_OSS_X.has(id)) continue
    const missing = NODE_PLUGIN_IDS.filter((pluginId) => !plugins.includes(pluginId))
    if (missing.length) problems.push(`${id} missing ${missing.join(', ')}`)
  }
  return problems
}

test('channels outside oss-x do not include node plugins', () => {
  const channels = loadChannels(join(repoRoot, 'channels'))
  const assembly = resolveAssemblyRoot()
  if (assembly == null) console.log('未检查商业渠道')
  else channels.push(...loadChannels(join(assembly, 'channels')))
  assert.equal(NODE_PLUGIN_IDS.length, 13)
  assert.deepEqual(nodeChannelProblems(channels, REQUIRE_OSS_X_CLOSURE), [])
  const player = channels.find((channel) => channel.id === PLAYER_OSS_X)
  assert.ok(player)
  const playerPlugins = Array.isArray(player.plugins) ? player.plugins : []
  assert.deepEqual(
    playerPlugins.filter((pluginId) => NODE_PLUGIN_IDS.includes(pluginId)),
    [],
  )
})

test('oss-x closure counts every node plugin except the player channel', () => {
  const channels = [
    { id: 'android-oss-release', plugins: ['speech-capture'] },
    { id: 'android-oss-sideload', plugins: ['lan-core'] },
    { id: 'android-oss-x-release', plugins: [] },
    { id: 'android-player-oss-x-sideload', plugins: ['lan-core'] },
  ]
  assert.deepEqual(nodeChannelProblems(channels, false), ['android-oss-sideload lists lan-core'])
  const closed = nodeChannelProblems(channels, true)
  assert.equal(closed.includes('android-oss-sideload lists lan-core'), true)
  assert.equal(closed.some((line) => line.startsWith('android-oss-x-release missing')), true)
  assert.equal(closed.some((line) => line.includes('android-player-oss-x-sideload')), false)
  const full = {
    id: 'android-oss-x-sideload',
    plugins: [...NODE_PLUGIN_IDS],
  }
  assert.deepEqual(nodeChannelProblems([full], true), [])
})

test('cast guest bars pad --safe-top', () => {
  const src = readFileSync(join(repoRoot, 'plugins/cast-display/web/displayCast/guestHtml.ts'), 'utf8')
  assert.match(src, /\.bar \{[^}]*--safe-top/s)
  assert.match(src, /\.speech-bar \{[^}]*--safe-top/s)
})

test('node plugin dialogs use decision surfaces', () => {
  const gateHosts = [
    'plugins/node-mesh/web/components/MineDevicePickModal.tsx',
    'plugins/node-mesh-data/web/components/SessionDataConsentModal.tsx',
    'plugins/node-nearby/web/components/PairOfferHostBridge.tsx',
    'plugins/node-mine/web/components/MineClaimConsentModal.tsx',
    'plugins/node-nearby/web/components/MineJoinConfirmModal.tsx',
    'plugins/node-linked/web/components/LinkedHomePanel.tsx',
  ]
  for (const rel of gateHosts) {
    const src = readFileSync(join(repoRoot, rel), 'utf8')
    assert.match(src, /decision-surface/, `${rel} must opt into decision-surface`)
    // Opening tags may span lines and contain `=>`; require className before
    // the first attribute that introduces `>` (arrow handlers).
    for (const m of src.matchAll(/<Modal\b([\s\S]*?)>/g)) {
      const attrs = m[1]
      // Stop at first top-level `>` already handled by non-greedy; reject
      // matches that truncated inside an arrow by requiring decision-surface
      // appears before any `=>`.
      const beforeArrow = attrs.split('=>')[0] ?? attrs
      assert.match(
        beforeArrow,
        /decision-surface/,
        `${rel}: every <Modal must include decision-surface before handlers`,
      )
    }
  }
})
