import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost } from '../../../packages/plugin-api/src/index.ts'
import { plugin } from '../web/index.ts'

test('points-subscription answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('points-subscription', 'ping', {}), {
    id: 'points-subscription',
    method: 'ping',
  })
  host.remove('points-subscription')
  await assert.rejects(() => host.call('points-subscription', 'ping', {}), /not installed/)
})