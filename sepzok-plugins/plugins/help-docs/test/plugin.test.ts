import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost } from '../../../packages/plugin-api/src/index.ts'
import { plugin } from '../web/index.ts'

test('help-docs answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('help-docs', 'ping', {}), { id: 'help-docs', method: 'ping' })
  host.remove('help-docs')
  await assert.rejects(() => host.call('help-docs', 'ping', {}), /not installed/)
})
