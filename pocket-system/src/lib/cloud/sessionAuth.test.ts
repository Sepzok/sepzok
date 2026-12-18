import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { CloudApiError } from './commercial-core.ts'
import {
  fetchCloudWithSessionRetry,
  isCloudSessionUnauthorizedBody,
  recoverCloudSessionAfterUnauthorized,
} from './sessionAuth.ts'

describe('isCloudSessionUnauthorizedBody', () => {
  it('recognizes Sepzok login session 401 bodies', () => {
    assert.equal(
      isCloudSessionUnauthorizedBody(
        '{"error":"unauthorized","message":"会话无效或已过期"}',
      ),
      true,
    )
    assert.equal(isCloudSessionUnauthorizedBody('需要登录'), true)
  })

  it('does not treat a BYOK API Key 401 as a Sepzok session expiry', () => {
    assert.equal(
      isCloudSessionUnauthorizedBody(
        'Incorrect API key provided: sk-****. You can find your API key at https://platform.openai.com.',
      ),
      false,
    )
    assert.equal(isCloudSessionUnauthorizedBody(''), false)
  })
})

describe('recoverCloudSessionAfterUnauthorized', () => {
  it('retries with the new access token after a successful refresh', async () => {
    const out = await recoverCloudSessionAfterUnauthorized('https://api.example', {
      refresh: async () => 'ok',
      readAccessToken: () => 'new-access',
    })
    assert.deepEqual(out, { action: 'retry', token: 'new-access' })
  })

  it('asks for login only when refresh is rejected', async () => {
    const out = await recoverCloudSessionAfterUnauthorized('https://api.example', {
      refresh: async () => 'rejected',
      readAccessToken: () => 'stale',
    })
    assert.deepEqual(out, { action: 'login' })
  })

  it('keeps the session when refresh is unreachable', async () => {
    const out = await recoverCloudSessionAfterUnauthorized('https://api.example', {
      refresh: async () => 'unavailable',
      readAccessToken: () => 'stale',
    })
    assert.deepEqual(out, { action: 'network' })
  })
})

describe('fetchCloudWithSessionRetry', () => {
  it('clears tokens only after refresh succeeds and the retry is still 401', async () => {
    const {
      setCloudSessionToken,
      setCloudRefreshToken,
      getCloudSessionToken,
      getLastSessionEnd,
    } = await import('./prefs.ts')
    const memory = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        get length() {
          return memory.size
        },
        clear() {
          memory.clear()
        },
        getItem(key: string) {
          return memory.get(key) ?? null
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
      },
      configurable: true,
    })
    setCloudSessionToken('new-access')
    setCloudRefreshToken('R'.repeat(32))
    let calls = 0
    const fetchImpl = (async () => {
      calls += 1
      return new Response('{"message":"会话无效或已过期"}', { status: 401 })
    }) as typeof fetch
    await assert.rejects(
      () =>
        fetchCloudWithSessionRetry({
          url: 'https://api.example/v1/me',
          accessToken: 'old',
          base: 'https://api.example',
          fetchImpl,
          recover: async () => ({ action: 'retry', token: 'new-access' }),
        }),
      (err: unknown) => err instanceof CloudApiError && err.status === 401,
    )
    assert.equal(calls, 2)
    assert.equal(getCloudSessionToken(), null)
    assert.equal(getLastSessionEnd()?.reason, 'retry_unauthorized')
  })

  it('does not wipe a newer stored ticket when the retry used a stale access', async () => {
    const {
      setCloudSessionToken,
      setCloudRefreshToken,
      getCloudSessionToken,
      getCloudRefreshToken,
    } = await import('./prefs.ts')
    const memory = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        get length() {
          return memory.size
        },
        clear() {
          memory.clear()
        },
        getItem(key: string) {
          return memory.get(key) ?? null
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
      },
      configurable: true,
    })
    setCloudSessionToken('newer-access')
    setCloudRefreshToken('N'.repeat(32))
    const seen: string[] = []
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get('Authorization') || ''
      seen.push(auth)
      if (auth === 'Bearer newer-access') {
        return new Response('{"ok":true}', { status: 200 })
      }
      return new Response('{"message":"会话无效或已过期"}', { status: 401 })
    }) as typeof fetch
    const res = await fetchCloudWithSessionRetry({
      url: 'https://api.example/v1/me',
      accessToken: 'old',
      base: 'https://api.example',
      fetchImpl,
      recover: async () => ({ action: 'retry', token: 'stale-access' }),
    })
    assert.equal(res.status, 200)
    assert.deepEqual(seen, [
      'Bearer old',
      'Bearer stale-access',
      'Bearer newer-access',
    ])
    assert.equal(getCloudSessionToken(), 'newer-access')
    assert.equal(getCloudRefreshToken(), 'N'.repeat(32))
  })

  it('passes backendId into recover so routed sessions refresh the right ticket', async () => {
    let seen: string | undefined
    const fetchImpl = (async () =>
      new Response('{"message":"会话无效或已过期"}', { status: 401 })) as typeof fetch
    await assert.rejects(
      () =>
        fetchCloudWithSessionRetry({
          url: 'https://api.example/v1/me',
          accessToken: 'old',
          base: 'https://api.example',
          backendId: 'cloud-selfhost:home',
          fetchImpl,
          recover: async (_base, opts) => {
            seen = opts?.backendId
            return { action: 'login' }
          },
        }),
      (err: unknown) => err instanceof CloudApiError && err.status === 401,
    )
    assert.equal(seen, 'cloud-selfhost:home')
  })
})

describe('host Sepzok-session fetch inventory', () => {
  const cloudDir = dirname(fileURLToPath(import.meta.url))

  it('businessApi uses the shared retry instead of a second 401 loop', () => {
    const src = readFileSync(join(cloudDir, 'providers/api-client.ts'), 'utf8')
    assert.match(src, /fetchCloudWithSessionRetry/)
    assert.doesNotMatch(
      src,
      /if \(res\.status === 401 && init\.auth !== false/,
    )
  })

  it('official AI and backup blobs also call the shared retry', () => {
    const llm = readFileSync(join(cloudDir, 'llm.ts'), 'utf8')
    const backups = readFileSync(join(cloudDir, 'backups.ts'), 'utf8')
    assert.match(llm, /fetchCloudWithSessionRetry/)
    const chat = llm.slice(llm.indexOf('export async function cloudChatCompletions'))
    assert.match(chat, /ensureCloudRunReady/)
    assert.ok(
      chat.indexOf('ensureCloudRunReady') <
        chat.indexOf('fetchOfficialLlmWithSessionRetry'),
    )
    assert.match(chat, /rememberedCloudRunScaleToZero\(base\) === true/)
    assert.match(
      chat.slice(0, chat.indexOf('fetchOfficialLlmWithSessionRetry')),
      /await fetchPublicAuthConfig/,
    )
    assert.match(chat, /isOfficialLlmHoldCold/)
    assert.match(chat, /force:\s*true/)
    assert.match(backups, /fetchCloudWithSessionRetry/)
  })
})
