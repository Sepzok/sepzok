import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost } from '../../../packages/plugin-api/src/index.ts'
import { plugin } from '../web/index.ts'

test('remix-templates lists recordings and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  const rows = await host.call('remix-templates', 'list', {})
  assert.ok(Array.isArray(rows) && rows.length > 0)
  assert.equal(new Set(rows.map((row) => row.replayId)).size, rows.length)
  host.remove('remix-templates')
  await assert.rejects(() => host.call('remix-templates', 'list', {}), /not installed/)
})
