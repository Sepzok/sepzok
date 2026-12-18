import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { playerCopierMissing, playerSourceCopierInstallsModules } from './player-copier-guard.mjs'

const openRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

test('the real pack-template copier takes its plugins from the player channel', () => {
  const text = readFileSync(join(openRoot, 'scripts/generate-player-sources.mjs'), 'utf8')
  assert.deepEqual(playerCopierMissing(text), [])
  assert.equal(playerSourceCopierInstallsModules(openRoot), true)
})

test('a copier that ignores the channel or the plugin list fails the guard', () => {
  const hardCoded = "import { pluginsForProfile } from './catalog.mjs'\nfor (const p of PLUGINS) { copyTree(join(root, 'android/src/main/kotlin')) }\n.androidEntry"
  const missing = playerCopierMissing(hardCoded)
  assert.ok(missing.some((m) => m.includes('VITE_CHANNEL_ID')))
  assert.ok(missing.some((m) => m.includes('channel manifest plugins')))
})

test('a missing copier script is not an installed copier', () => {
  assert.equal(playerSourceCopierInstallsModules('/nonexistent-root'), false)
})
