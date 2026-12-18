import { it } from 'node:test'
import assert from 'node:assert/strict'
import { changedRunDocument, publishCompletedRun, subscribeCompletedRun } from './completedRunFiles.ts'

const old = { id: 'timer', entry: 'index.html', files: { 'index.html': 'A', 'app.js': 'green' } }

it('refreshes an existing run for edits, deletions and entry changes only', () => {
  assert.equal(changedRunDocument(old, { ...old, files: { ...old.files } }), false)
  assert.equal(changedRunDocument(old, { ...old, files: { ...old.files, 'app.js': 'lilac' } }), true)
  assert.equal(changedRunDocument(old, { ...old, files: { 'index.html': 'A' } }), true)
  assert.equal(changedRunDocument(old, { ...old, entry: 'other.html' }), true)
  assert.equal(changedRunDocument(old, { ...old, id: 'notes', files: {} }), false)
})

it('delivers settled files to mounted pages only', () => {
  const seen: string[] = []
  const dispose = subscribeCompletedRun(row => seen.push(row.files['app.js']))
  publishCompletedRun(old)
  dispose()
  publishCompletedRun(old)
  assert.deepEqual(seen, ['green'])
})
