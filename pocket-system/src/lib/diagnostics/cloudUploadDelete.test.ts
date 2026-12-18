import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  __resetCloudUploadLedgerForTests,
  listCloudUploadLedger,
  recordCloudUpload,
  removeCloudUploadByCloudId,
  removeCloudUploadById,
} from './cloudUploadLedger.ts'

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

describe('cloud upload delete sync', () => {
  it('keeps ledger row when cloud delete fails (caller must not clear)', () => {
    recordCloudUpload({
      channel: 'feedback',
      cloudId: 'diag_keep',
      categories: ['messages'],
      summary: 'keep me',
    })
    assert.equal(listCloudUploadLedger().length, 1)
    // Simulate failed API: do not call remove*
    assert.equal(listCloudUploadLedger()[0]?.cloudId, 'diag_keep')
  })

  it('clears ledger by cloudId only after successful delete', () => {
    recordCloudUpload({
      channel: 'feedback',
      cloudId: 'diag_gone',
      categories: ['messages'],
      summary: 'gone',
    })
    assert.equal(removeCloudUploadByCloudId('diag_gone'), true)
    assert.equal(listCloudUploadLedger().length, 0)
  })

  it('clears local-only rows by id without cloudId', () => {
    const row = recordCloudUpload({
      channel: 'diagnostic_manual',
      categories: ['diagnostic'],
      summary: 'local only',
    })
    assert.ok(!row.cloudId)
    assert.equal(removeCloudUploadById(row.id), true)
    assert.equal(listCloudUploadLedger().length, 0)
  })

  it('does not remove unrelated rows when cloudId misses', () => {
    recordCloudUpload({
      channel: 'repair',
      cloudId: 'diag_a',
      categories: ['code'],
      summary: 'a',
    })
    assert.equal(removeCloudUploadByCloudId('diag_missing'), false)
    assert.equal(listCloudUploadLedger().length, 1)
  })
})
