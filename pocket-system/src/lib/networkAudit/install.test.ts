import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { installHostNetworkAudit } from './install.ts'
import {
  clearNetworkAudit,
  isNetworkBlocked,
  listNetworkAuditEntries,
  resetNetworkAuditStoreForTests,
  setNetworkBlocked,
} from './store.ts'
import { NETWORK_BLOCKED_CODE } from './types.ts'

const memory = new Map<string, string>()
const origFetch = globalThis.fetch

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
  setLocaleForTests('zh-CN')
  Object.defineProperty(globalThis, 'location', {
    value: { origin: 'https://app.example', href: 'https://app.example/' },
    configurable: true,
  })
  ;(globalThis as { __sepzokHostNetworkAuditInstalled?: boolean }).__sepzokHostNetworkAuditInstalled =
    false
})

afterEach(() => {
  setNetworkBlocked(false)
  clearNetworkAudit()
  resetNetworkAuditStoreForTests()
  memory.clear()
  globalThis.fetch = origFetch
  delete (globalThis as { __sepzokHostNetworkAuditInstalled?: boolean })
    .__sepzokHostNetworkAuditInstalled
})

describe('networkAudit install', () => {
  it('records a remote fetch and can block the next one', async () => {
    globalThis.fetch = (async () =>
      new Response('ok', { status: 200 })) as typeof fetch
    installHostNetworkAudit()
    const res = await fetch('https://api.example/health')
    assert.equal(res.status, 200)
    const allowed = listNetworkAuditEntries()
    assert.equal(allowed.length, 1)
    assert.equal(allowed[0]?.outcome, 'ok')
    assert.equal(allowed[0]?.status, 200)

    setNetworkBlocked(true)
    await assert.rejects(
      () => fetch('https://api.example/health'),
      (err: unknown) => {
        assert.ok(err instanceof TypeError)
        assert.equal((err as Error).name, NETWORK_BLOCKED_CODE)
        return true
      },
    )
    const rows = listNetworkAuditEntries()
    assert.equal(rows[0]?.outcome, 'blocked')
    assert.equal(isNetworkBlocked(), true)
  })

  it('does not record same-origin asset loads', async () => {
    globalThis.fetch = (async () =>
      new Response('ok', { status: 200 })) as typeof fetch
    installHostNetworkAudit()
    await fetch('https://app.example/index.js')
    assert.equal(listNetworkAuditEntries().length, 0)
  })
})
