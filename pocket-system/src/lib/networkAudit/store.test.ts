import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  clearNetworkAudit,
  flushNetworkAuditPersist,
  isNetworkBlocked,
  listNetworkAuditEntries,
  recordNetworkAudit,
  resetNetworkAuditStoreForTests,
  setNetworkBlocked,
} from './store.ts'
import { NETWORK_AUDIT_STORAGE_KEY } from './types.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

beforeEach(() => {
  memory.clear()
  installLocalStorageMock()
  resetNetworkAuditStoreForTests()
})

afterEach(() => {
  resetNetworkAuditStoreForTests()
  memory.clear()
})

describe('networkAudit store', () => {
  it('persists the block switch', () => {
    assert.equal(isNetworkBlocked(), false)
    setNetworkBlocked(true)
    assert.equal(isNetworkBlocked(), true)
    const raw = localStorage.getItem(NETWORK_AUDIT_STORAGE_KEY)
    assert.ok(raw)
    assert.match(raw, /"blocked":true/)
  })

  it('keeps a newest-first ring and can clear', () => {
    recordNetworkAudit({
      method: 'GET',
      url: 'https://api.example/a',
      source: 'host',
      outcome: 'ok',
      kind: 'fetch',
    })
    recordNetworkAudit({
      method: 'POST',
      url: 'https://api.example/b?token=abc',
      source: 'app',
      appId: 'demo',
      outcome: 'blocked',
      kind: 'fetch',
    })
    const rows = listNetworkAuditEntries()
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.method, 'POST')
    assert.equal(rows[0]?.outcome, 'blocked')
    assert.doesNotMatch(rows[0]?.url || '', /abc/)
    clearNetworkAudit()
    assert.equal(listNetworkAuditEntries().length, 0)
    assert.equal(isNetworkBlocked(), false)
  })

  it('keeps the request ring in memory and writes localStorage once', () => {
    let writes = 0
    const orig = localStorage.setItem.bind(localStorage)
    localStorage.setItem = (key: string, value: string) => {
      writes += 1
      orig(key, value)
    }
    for (let i = 0; i < 20; i += 1) {
      recordNetworkAudit({
        method: 'GET',
        url: `https://api.example/${i}`,
        source: 'host',
        outcome: 'ok',
        kind: 'fetch',
      })
    }
    assert.equal(listNetworkAuditEntries().length, 20)
    assert.equal(writes, 0)
    flushNetworkAuditPersist()
    assert.equal(writes, 1)
    const raw = localStorage.getItem(NETWORK_AUDIT_STORAGE_KEY)
    assert.ok(raw)
    assert.match(raw, /api\.example\/0/)
  })
})
