import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { RECORDS_V2_JS, RECORDS_V2_SCHEMA } from '../src/lib/durableStore/starterRecords.ts'

test('the community notebook ships the same records API and schema as new projects', async () => {
  const source = await readFile(new URL('../examples/notes.sepzok.json', import.meta.url), 'utf8')
  const { app } = JSON.parse(source)
  assert.equal(app.files['shared/records.js'], RECORDS_V2_JS)
  assert.deepEqual(JSON.parse(app.files['db-schema.json']), JSON.parse(RECORDS_V2_SCHEMA))
  assert.deepEqual(app.requestedCapabilities, [
    { connectionId: 'sepzok-store', capabilities: ['store_read', 'store_write', 'store_blob'] },
  ])
})
