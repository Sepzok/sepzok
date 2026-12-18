import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  clearStudioRunLease,
  readStudioRunLease,
  rememberStudioLeaseAppliedSeq,
  STUDIO_RUN_LEASE_KEY,
  writeStudioRunLease,
} from './studioRunLease.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage() {
  const store = new Map<string, string>()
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
    },
  })
}

beforeEach(() => {
  mockLocalStorage()
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('studioRunLease', () => {
  it('round-trips a valid lease', () => {
    writeStudioRunLease({
      appId: 'app_1',
      startedAt: 1_700_000_000_000,
      lastUserPrompt: '改标题',
      taskBrief: '先改首页',
      nativeRunId: 'run-native-1',
      lastAppliedSeq: 12,
    })
    assert.deepEqual(readStudioRunLease(), {
      appId: 'app_1',
      startedAt: 1_700_000_000_000,
      lastUserPrompt: '改标题',
      taskBrief: '先改首页',
      nativeRunId: 'run-native-1',
      lastAppliedSeq: 12,
    })
    clearStudioRunLease()
    assert.equal(readStudioRunLease(), null)
    assert.equal(localStorage.getItem(STUDIO_RUN_LEASE_KEY), null)
  })

  it('advances lastAppliedSeq on the existing lease', () => {
    writeStudioRunLease({
      appId: 'app_1',
      startedAt: 10,
      nativeRunId: 'run-1',
      lastAppliedSeq: 3,
    })
    rememberStudioLeaseAppliedSeq(3)
    assert.equal(readStudioRunLease()?.lastAppliedSeq, 3)
    rememberStudioLeaseAppliedSeq(8)
    assert.equal(readStudioRunLease()?.lastAppliedSeq, 8)
  })

  it('returns null for junk', () => {
    localStorage.setItem(STUDIO_RUN_LEASE_KEY, '{')
    assert.equal(readStudioRunLease(), null)
    localStorage.setItem(STUDIO_RUN_LEASE_KEY, JSON.stringify({ appId: '' }))
    assert.equal(readStudioRunLease(), null)
  })
})
