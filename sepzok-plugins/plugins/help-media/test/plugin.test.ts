import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost } from '../../../packages/plugin-api/src/index.ts'
import { plugin } from '../web/index.ts'

test('help-media answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('help-media', 'ping', {}), { id: 'help-media', method: 'ping' })
  host.remove('help-media')
  await assert.rejects(() => host.call('help-media', 'ping', {}), /not installed/)
})
