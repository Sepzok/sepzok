import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertReadonlyChildTool,
  explorePayloadHasFilesBody,
  exploreReadonlySummary,
} from './exploreReadonly.ts'
import { fileIndexForJob } from './jobs.ts'

describe('exploreReadonly', () => {
  it('rejects writes and shares the same files object', () => {
    assert.throws(() => assertReadonlyChildTool('write_file'), /只读探索/)
    assert.doesNotThrow(() => assertReadonlyChildTool('read_file'))
    assert.doesNotThrow(() => assertReadonlyChildTool('list_files'))
    const body = '<p>secret-child-fixture</p>'
    const files = { 'index.html': body, 'main.js': 'void 0' }
    const summary = exploreReadonlySummary(files, 'void')
    assert.match(summary, /main.js/)
    assert.equal(explorePayloadHasFilesBody(fileIndexForJob(files), body), false)
    assert.equal(files['index.html'], body)
  })
})
