import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from './assembly-root.mjs'
import { loadChannels, loadPlugins } from './contract.mjs'
import { channelSettingsEntries, pluginSettingsSections } from './settings-entries.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const pluginsDir = join(repoRoot, 'plugins')
const snapshot = JSON.parse(
  readFileSync(join(repoRoot, 'docs/plugin-contract/settings-entries.json'), 'utf8'),
)
const channels = loadChannels(join(repoRoot, 'channels'))

test('every open channel shows exactly the settings entries its plugins contribute', () => {
  assert.deepEqual(Object.keys(snapshot).sort(), channels.map((channel) => channel.id).sort())
  for (const channel of channels) {
    assert.deepEqual(channelSettingsEntries(pluginsDir, channel), snapshot[channel.id], channel.id)
  }
})

test('a settings entry id is plugin: plus the id of the plugin that contributes it', () => {
  for (const id of loadPlugins(pluginsDir).keys()) {
    for (const row of pluginSettingsSections(pluginsDir, id)) {
      assert.equal(row.id, `plugin:${id}`)
      assert.equal(row.pluginId, id)
    }
  }
})

test('open channels outside the experimental line show no device and interconnect entries', () => {
  const core = channels.filter((channel) => !channel.id.includes('-oss-x'))
  assert.ok(core.length > 0)
  for (const channel of core) {
    assert.deepEqual(channelSettingsEntries(pluginsDir, channel), [], channel.id)
  }
})

const assembly = resolveAssemblyRoot()
test(
  'core editions in the assembly show no settings entries',
  { skip: assembly ? false : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.' },
  () => {
    const own = loadChannels(join(assembly, 'channels'))
    assert.ok(own.length > 0)
    for (const channel of own) {
      if (channel.id.includes('-oss-x')) continue
      assert.deepEqual(channelSettingsEntries(pluginsDir, channel), [], channel.id)
    }
  },
)
