import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost } from '../../../packages/plugin-api/src/index.ts'
import { plugin } from '../web/index.ts'

test('file-import declares fileImport.external and disappears when removed', () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(host.list(), ['file-import'])
  assert.deepEqual(plugin.manifest.provides, ['fileImport.external'])
  host.remove('file-import')
  assert.deepEqual(host.list(), [])
})