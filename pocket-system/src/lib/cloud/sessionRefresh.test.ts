import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { accountResponseGuard, tryRefreshSession } from './providers/api-client.ts'
import {
  applyReturnedCloudTokens,
  getCloudRefreshToken,
  getCloudSessionToken,
  setCloudRefreshToken,
  setCloudSessionToken,
} from './prefs.ts'

function jwtWithExp(exp: number): string {
  const header = Buffer.from('{"alg":"none"}').toString('base64url')
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url')
  return `${header}.${payload}.x`
}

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

const originalFetch = globalThis.fetch

afterEach(() => {
  memory.clear()
  globalThis.fetch = originalFetch
})

describe('account response ownership', () => {
  it('accepts the retried catalog after rotating access and refresh tokens', async () => {
    installLocalStorageMock()
    setCloudSessionToken('old')
    setCloudRefreshToken('R'.repeat(64))
    const accept = accountResponseGuard()
    globalThis.fetch = async () => Response.json({ token: 'new', refreshToken: 'S'.repeat(64) })
    assert.equal(await tryRefreshSession('https://api.example'), 'ok')
    assert.doesNotThrow(accept)
  })

  it('rejects both pending reads and writes after another sign-in or logout', async () => {
    installLocalStorageMock()
    setCloudSessionToken('original')
    const read = accountResponseGuard()
    const write = accountResponseGuard()
    const pending = Promise.resolve().then(() => [read, write].forEach((check) => assert.throws(check)))
    applyReturnedCloudTokens({ token: 'different', refreshToken: 'T'.repeat(64) })
    await pending
    const other = accountResponseGuard()
    setCloudSessionToken(null, 'logout')
    assert.throws(other)
  })
})

describe('tryRefreshSession', () => {
  it('keeps the session when no refresh token is stored', async () => {
    installLocalStorageMock()
    setCloudSessionToken('old')
    globalThis.fetch = (async () => {
      throw new Error('refresh must not run without a token')
    }) as typeof fetch
    assert.equal(await tryRefreshSession('https://api.example'), 'rejected')
    assert.equal(getCloudSessionToken(), 'old')
  })

  it('clears the session when refresh is rejected and access is not a live JWT', async () => {
    installLocalStorageMock()
    setCloudSessionToken('old')
    setCloudRefreshToken('refresh-1')
    globalThis.fetch = (async () =>
      new Response('{"error":"unauthorized"}', { status: 401 })) as typeof fetch
    assert.equal(await tryRefreshSession('https://api.example'), 'rejected')
    assert.equal(getCloudSessionToken(), null)
    assert.equal(getCloudRefreshToken(), null)
  })

  it('keeps an unexpired access JWT when refresh is rejected', async () => {
    installLocalStorageMock()
    const live = jwtWithExp(Math.floor(Date.now() / 1000) + 600)
    setCloudSessionToken(live)
    setCloudRefreshToken('refresh-token-ok1')
    globalThis.fetch = (async () =>
      new Response('{"error":"unauthorized"}', { status: 401 })) as typeof fetch
    assert.equal(await tryRefreshSession('https://api.example'), 'rejected')
    assert.equal(getCloudSessionToken(), live)
    assert.equal(getCloudRefreshToken(), null)
  })

  it('clears an expired access JWT when refresh is rejected', async () => {
    installLocalStorageMock()
    setCloudSessionToken(jwtWithExp(Math.floor(Date.now() / 1000) - 10))
    setCloudRefreshToken('refresh-token-ok1')
    globalThis.fetch = (async () =>
      new Response('{"error":"unauthorized"}', { status: 401 })) as typeof fetch
    assert.equal(await tryRefreshSession('https://api.example'), 'rejected')
    assert.equal(getCloudSessionToken(), null)
    assert.equal(getCloudRefreshToken(), null)
  })

  it('keeps the session when refresh is down or unreachable', async () => {
    installLocalStorageMock()
    setCloudSessionToken('old')
    setCloudRefreshToken('refresh-1')
    globalThis.fetch = (async () =>
      new Response('down', { status: 502 })) as typeof fetch
    assert.equal(await tryRefreshSession('https://api.example'), 'unavailable')
    assert.equal(getCloudSessionToken(), 'old')

    globalThis.fetch = (async () => {
      throw new Error('offline')
    }) as typeof fetch
    assert.equal(await tryRefreshSession('https://api.example'), 'unavailable')
    assert.equal(getCloudSessionToken(), 'old')
  })

  it('shares one in-flight refresh so a second caller does not send the old ticket', async () => {
    installLocalStorageMock()
    setCloudSessionToken('old')
    setCloudRefreshToken('R'.repeat(32))
    let calls = 0
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    globalThis.fetch = (async () => {
      calls += 1
      await gate
      return new Response(
        JSON.stringify({ token: 'new', refreshToken: 'N'.repeat(32) }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch
    const first = tryRefreshSession('https://api.example')
    const second = tryRefreshSession('https://api.example')
    release()
    assert.deepEqual(await Promise.all([first, second]), ['ok', 'ok'])
    assert.equal(calls, 1)
    assert.equal(getCloudSessionToken(), 'new')
    assert.equal(getCloudRefreshToken(), 'N'.repeat(32))
  })

  it('keeps a newer ticket when a stale refresh is rejected', async () => {
    installLocalStorageMock()
    const live = jwtWithExp(Math.floor(Date.now() / 1000) + 600)
    const newer = jwtWithExp(Math.floor(Date.now() / 1000) + 1200)
    setCloudSessionToken(live)
    setCloudRefreshToken('O'.repeat(32))
    globalThis.fetch = (async () => {
      setCloudSessionToken(newer)
      setCloudRefreshToken('N'.repeat(32))
      return new Response('{"error":"unauthorized"}', { status: 401 })
    }) as typeof fetch
    assert.equal(await tryRefreshSession('https://api.example'), 'ok')
    assert.equal(getCloudSessionToken(), newer)
    assert.equal(getCloudRefreshToken(), 'N'.repeat(32))
  })

  it('stores the new access token on success', async () => {
    installLocalStorageMock()
    setCloudSessionToken('old')
    setCloudRefreshToken('refresh-1')
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ token: 'new', refreshToken: 'r2' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch
    assert.equal(await tryRefreshSession('https://api.example'), 'ok')
    assert.equal(getCloudSessionToken(), 'new')
  })
})
