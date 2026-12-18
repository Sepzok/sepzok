import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost } from '../../../packages/plugin-api/src/index.ts'
import { plugin } from '../web/index.ts'

test('points-quota answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('points-quota', 'ping', {}), {
    id: 'points-quota',
    method: 'ping',
  })
  host.remove('points-quota')
  await assert.rejects(() => host.call('points-quota', 'ping', {}), /not installed/)
})