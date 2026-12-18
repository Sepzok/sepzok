import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  CLOUD_UPLOAD_LEDGER_KEY,
  __resetCloudUploadLedgerForTests,
  clearCloudUploadLedger,
  listCloudUploadLedger,
  recordCloudUpload,
  removeCloudUploadByCloudId,
  removeCloudUploadById,
} from './cloudUploadLedger.ts'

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
  __resetCloudUploadLedgerForTests()
})

afterEach(() => {
  __resetCloudUploadLedgerForTests()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('cloudUploadLedger', () => {
  it('records and lists newest first', () => {
    recordCloudUpload({
      channel: 'feedback',
      summary: 'older',
      categories: ['messages'],
      ts: 100,
      id: 'a',
    })
    recordCloudUpload({
      channel: 'diagnostic_auto',
      summary: 'newer',
      categories: ['errors'],
      ts: 200,
      id: 'b',
    })
    const rows = listCloudUploadLedger()
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.id, 'b')
    assert.equal(rows[1]?.id, 'a')
    assert.ok(localStorage.getItem(CLOUD_UPLOAD_LEDGER_KEY))
  })

  it('removes by id and cloudId', () => {
    recordCloudUpload({
      channel: 'repair',
      summary: 'fix',
      categories: ['code'],
      cloudId: 'cloud_1',
      id: 'local_1',
    })
    assert.equal(removeCloudUploadById('local_1'), true)
    assert.equal(listCloudUploadLedger().length, 0)
    recordCloudUpload({
      channel: 'session_stats',
      summary: 'sess',
      categories: ['usage_only'],
      cloudId: 'cloud_2',
      id: 'local_2',
    })
    assert.equal(removeCloudUploadByCloudId('cloud_2'), true)
    assert.equal(listCloudUploadLedger().length, 0)
  })

  it('clear empties ledger', () => {
    recordCloudUpload({
      channel: 'token_usage',
      summary: 'tokens',
      categories: ['usage_only'],
    })
    clearCloudUploadLedger()
    assert.deepEqual(listCloudUploadLedger(), [])
  })
})
