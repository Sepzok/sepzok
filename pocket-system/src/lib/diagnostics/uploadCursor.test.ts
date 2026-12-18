import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  clearIssueJournal,
  recordIssue,
} from './issueJournal.ts'
import {
  clearUploadedIssueMarks,
  isIssuePendingUpload,
  listPendingIssues,
  markIssuesUploaded,
} from './uploadCursor.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
      clear() {
        store.clear()
      },
    },
  })
}

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('uploadCursor', () => {
  it('treats unmarked issues as pending, then skips after mark', () => {
    mockLocalStorage()
    clearIssueJournal()
    const first = recordIssue({ kind: 'host', message: 'alpha', ts: 1 })
    const second = recordIssue({ kind: 'host', message: 'beta', ts: 2 })
    assert.deepEqual(
      listPendingIssues([first, second]).map((i) => i.id),
      [first.id, second.id],
    )
    markIssuesUploaded([first])
    assert.equal(isIssuePendingUpload(first), false)
    assert.equal(isIssuePendingUpload(second), true)
    assert.deepEqual(
      listPendingIssues([first, second]).map((i) => i.id),
      [second.id],
    )
  })

  it('re-pends when count or ts advances', () => {
    mockLocalStorage()
    clearIssueJournal()
    const first = recordIssue({
      kind: 'host',
      message: 'repeat',
      stack: 'Error: x\n    at foo (a.js:1:1)',
      ts: 10,
    })
    markIssuesUploaded([first])
    assert.equal(isIssuePendingUpload(first), false)
    const bumped = recordIssue({
      kind: 'host',
      message: 'repeat',
      stack: 'Error: x\n    at foo (a.js:1:1)',
      ts: 20,
    })
    assert.equal(bumped.id, first.id)
    assert.equal(bumped.count, 2)
    assert.equal(isIssuePendingUpload(bumped), true)
  })

  it('clearIssueJournal also clears upload marks', () => {
    mockLocalStorage()
    clearIssueJournal()
    const row = recordIssue({ kind: 'host', message: 'gone', ts: 1 })
    markIssuesUploaded([row])
    assert.equal(isIssuePendingUpload(row), false)
    clearIssueJournal()
    assert.equal(isIssuePendingUpload(row), true)
    clearUploadedIssueMarks()
  })
})
