import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { clearIssueJournal, listIssues } from './issueJournal.ts'
import {
  __resetAutoUploadStateForTests,
  __setAutoUploadDepsForTests,
} from './autoUpload.ts'
import { isAbortLike, reportProcessError } from './reportProcessError.ts'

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

beforeEach(() => {
  mockLocalStorage()
  __resetAutoUploadStateForTests()
  __setAutoUploadDepsForTests({
    canUpload: () => false,
    hasConsent: () => false,
    submit: async () => {},
  })
})

afterEach(() => {
  clearIssueJournal()
  __resetAutoUploadStateForTests()
  __setAutoUploadDepsForTests(null)
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('reportProcessError', () => {
  it('skips AbortError', () => {
    const err = new DOMException('Aborted', 'AbortError')
    assert.equal(isAbortLike(err), true)
    assert.equal(reportProcessError(err, { kind: 'host' }), null)
    assert.equal(listIssues().length, 0)
  })

  it('skips empty messages', () => {
    assert.equal(reportProcessError('   ', { kind: 'lan' }), null)
    assert.equal(listIssues().length, 0)
  })

  it('records classified issue and can auto-upload', async () => {
    const packs: unknown[] = []
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => true,
      submit: async (pack) => {
        packs.push(pack)
      },
      now: () => 50_000,
    })
    const rec = reportProcessError(new Error('LAN join failed'), {
      kind: 'lan',
      tags: ['lan', 'join'],
      appId: 'a1',
    })
    assert.ok(rec)
    assert.equal(rec!.kind, 'lan')
    assert.ok(listIssues().some((i) => i.message.includes('LAN join')))
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(packs.length, 1)
  })

  it('skipAutoUpload does not submit', async () => {
    let calls = 0
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => true,
      submit: async () => {
        calls += 1
      },
    })
    reportProcessError(new Error('x'), { kind: 'cloud', skipAutoUpload: true })
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(calls, 0)
    assert.equal(listIssues().length, 1)
  })
})
