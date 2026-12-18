import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost } from '../../../packages/plugin-api/src/index.ts'
import { plugin } from '../web/index.ts'

test('example-ping answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('example-ping', 'ping', {}), { id: 'example-ping', method: 'ping' })
  host.remove('example-ping')
  await assert.rejects(() => host.call('example-ping', 'ping', {}), /not installed/)
})
