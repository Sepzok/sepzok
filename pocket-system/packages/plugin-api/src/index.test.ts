import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost, definePlugin, migratePluginData } from './index.ts'

test('a removed plugin is not callable and an unknown method fails', async () => {
  const alarm = definePlugin({
    manifest: {
      id: 'alarm-exact',
      apiVersion: '1',
      provides: ['alarm.exact'],
      distribution: 'open',
    },
    api: { methods: [{ name: 'list', caller: 'host' }], events: [] },
    async call(method) {
      return { method }
    },
  })
  const host = createPluginHost([alarm])
  assert.deepEqual(await host.call('alarm-exact', 'list', {}), { method: 'list' })
  await assert.rejects(() => host.call('alarm-exact', 'missing', {}), /unknown method/)
  host.remove('alarm-exact')
  assert.deepEqual(host.list(), [])
  await assert.rejects(() => host.call('alarm-exact', 'list', {}), /not installed/)
})

test('plugin storage migrations apply frozen samples in order', () => {
  const stored = { version: 1, value: { name: 'alarm' } }
  const migrated = migratePluginData(stored, [
    { from: 1, to: 2, migrate: (value) => ({ ...(value as { name: string }), enabled: true }) },
  ], 2)
  assert.deepEqual(migrated, { version: 2, value: { name: 'alarm', enabled: true } })
  assert.throws(() => migratePluginData({ version: 3, value: {} }, [], 2), /newer/)
})
