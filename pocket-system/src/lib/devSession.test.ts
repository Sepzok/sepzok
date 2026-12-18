import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEV_SESSION_PATH,
  DURABLE_DEV_REFRESH_MIN_LENGTH,
  canAdoptStoredSession,
  isDurableDevSessionToken,
  isDurableDevRefreshToken,
  maybeAdoptDevSession,
  maybeAdoptEmuNativeSession,
  maybeSaveDevSession,
  maybeSaveEmuNativeSession,
  maybeClearDevSession,
  maybeClearEmuNativeSession,
  isEmuNativeSessionEnabled,
  shouldAdoptDevSession,
  shouldAdoptEmuNativeSession,
  shouldSaveDevSession,
  shouldSaveEmuNativeSession,
  shouldClearDevSession,
  shouldClearEmuNativeSession,
} from './devSession.ts'

const here = dirname(fileURLToPath(import.meta.url))
const jwt = 'eyJhbGciOiJub25lIn0.e30.x'
const durableRefresh = 'R'.repeat(DURABLE_DEV_REFRESH_MIN_LENGTH)
const stubRefresh = `${'x'.repeat(20)}-._`

function jwtWithExp(exp: number, sub?: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify(sub ? { exp, sub } : { exp })).toString(
    'base64url',
  )
  return `${header}.${payload}.x`
}

describe('devSession client gates', () => {
  it('treats only JWT-shaped access tokens as durable', () => {
    assert.equal(isDurableDevSessionToken(jwt), true)
    assert.equal(isDurableDevSessionToken('e2e-mock-session'), false)
    assert.equal(isDurableDevSessionToken('tok'), false)
    assert.equal(isDurableDevSessionToken(''), false)
  })

  it('rejects JSON null stubs and short refresh tokens', () => {
    assert.equal(isDurableDevRefreshToken(durableRefresh), true)
    assert.equal(isDurableDevRefreshToken('C'.repeat(37)), true)
    assert.equal(isDurableDevRefreshToken('refresh-token-ok1'), false)
    assert.equal(isDurableDevRefreshToken(stubRefresh), false)
    assert.equal(isDurableDevRefreshToken('null'), false)
    assert.equal(isDurableDevRefreshToken('undefined'), false)
    assert.equal(isDurableDevRefreshToken('r1'), false)
    assert.equal(isDurableDevRefreshToken(''), false)
  })

  it('adopts expired access only when a durable refresh is present', () => {
    const live = jwtWithExp(Math.floor(Date.now() / 1000) + 600)
    const expired = jwtWithExp(Math.floor(Date.now() / 1000) - 10)
    assert.equal(canAdoptStoredSession(live, null), true)
    assert.equal(canAdoptStoredSession(expired, durableRefresh), true)
    assert.equal(canAdoptStoredSession(expired, stubRefresh), false)
    assert.equal(canAdoptStoredSession(expired, null), false)
    assert.equal(canAdoptStoredSession(jwt, durableRefresh), true)
    assert.equal(canAdoptStoredSession(jwt, null), false)
  })

  it('adopts on official localhost dev without a durable session', () => {
    assert.equal(
      shouldAdoptDevSession({
        dev: true,
        hostname: '127.0.0.1',
        hasDurableSession: false,
      }),
      true,
    )
    assert.equal(
      shouldAdoptDevSession({
        dev: true,
        hostname: 'localhost',
        hasDurableSession: false,
      }),
      true,
    )
    assert.equal(
      shouldAdoptDevSession({
        dev: true,
        hostname: '127.0.0.1',
        hasDurableSession: false,
      }),
      true,
    )
  })

  it('treats native disabled as not an emulator test session', () => {
    assert.equal(isEmuNativeSessionEnabled(null), false)
    assert.equal(
      isEmuNativeSessionEnabled({ body: { error: 'disabled' } }),
      false,
    )
    assert.equal(
      isEmuNativeSessionEnabled({ body: { error: 'missing' } }),
      true,
    )
    assert.equal(isEmuNativeSessionEnabled({ body: {} }), true)
  })

  it('adopts on debug emulator native when there is no durable session', () => {
    assert.equal(
      shouldAdoptEmuNativeSession({
        androidShell: true,
        nativeAvailable: true,
        hasDurableSession: false,
      }),
      true,
    )
    assert.equal(
      shouldAdoptEmuNativeSession({
        androidShell: true,
        nativeAvailable: true,
        hasDurableSession: true,
      }),
      true,
    )
    assert.equal(
      shouldAdoptEmuNativeSession({
        androidShell: false,
        nativeAvailable: true,
        hasDurableSession: false,
      }),
      false,
    )
    assert.equal(
      shouldSaveEmuNativeSession({
        androidShell: true,
        nativeAvailable: true,
        sessionToken: jwt,
      }),
      true,
    )
    assert.equal(
      shouldSaveEmuNativeSession({
        androidShell: true,
        nativeAvailable: true,
        sessionToken: 'e2e-mock-session',
      }),
      false,
    )
  })

  it('emu native adopt uses the file payload and skips mocks', async () => {
    const calls = []
    const adopted = await maybeAdoptEmuNativeSession({
      androidShell: true,
      nativeAvailable: true,
      hasDurableSession: false,
      readNative: () => ({ sessionToken: jwt, refreshToken: durableRefresh }),
      adopt: async (input) => {
        calls.push(input.sessionToken)
        return { ok: true }
      },
    })
    assert.equal(adopted, 'adopted')
    assert.deepEqual(calls, [jwt])
    const skipped = await maybeAdoptEmuNativeSession({
      androidShell: true,
      nativeAvailable: true,
      hasDurableSession: false,
      e2eMockActive: true,
      readNative: () => {
        throw new Error('must not read')
      },
      adopt: async () => ({ ok: true }),
    })
    assert.equal(skipped, 'skipped')
  })

  it('emu native save writes JWT only', () => {
    const writes = []
    assert.equal(
      maybeSaveEmuNativeSession({
        androidShell: true,
        nativeAvailable: true,
        sessionToken: jwt,
        refreshToken: durableRefresh,
        writeNative: (session) => {
          writes.push(session.sessionToken)
          return true
        },
      }),
      'saved',
    )
    assert.deepEqual(writes, [jwt])
    assert.equal(
      maybeSaveEmuNativeSession({
        androidShell: true,
        nativeAvailable: true,
        sessionToken: 'e2e-mock-session',
        writeNative: () => {
          throw new Error('must not write')
        },
      }),
      'skipped',
    )
  })

  it('does not fetch on LAN hostname, production, or e2e mock', () => {
    const base = {
      dev: true,
      hostname: '127.0.0.1',
      hasDurableSession: false,
    }
    assert.equal(
      shouldAdoptDevSession({ ...base, hostname: '192.168.1.5' }),
      false,
    )
    assert.equal(shouldAdoptDevSession({ ...base, dev: false }), false)
    assert.equal(
      shouldAdoptDevSession({ ...base, hasDurableSession: true }),
      true,
    )
    assert.equal(
      shouldAdoptDevSession({ ...base, e2eMockActive: true }),
      false,
    )
  })

  it('saves only a JWT access token on loopback dev', () => {
    assert.equal(
      shouldSaveDevSession({
        dev: true,
        hostname: '127.0.0.1',
        sessionToken: jwt,
      }),
      true,
    )
    assert.equal(
      shouldSaveDevSession({
        dev: true,
        hostname: '127.0.0.1',
        sessionToken: 'e2e-mock-session',
      }),
      false,
    )
    assert.equal(
      shouldSaveDevSession({
        dev: true,
        hostname: '127.0.0.1',
        sessionToken: '',
      }),
      false,
    )
  })

  it('maybeAdopt fetches then adopt; missing or gated pages skip', async () => {
    const calls: string[] = []
    const adopted = await maybeAdoptDevSession({
      dev: true,
      hostname: '127.0.0.1',
      hasDurableSession: false,
      fetch: async (url) => {
        calls.push(String(url))
        return {
          ok: true,
          json: async () => ({ sessionToken: jwt, refreshToken: durableRefresh }),
        } as Response
      },
      adopt: async (input) => {
        calls.push(`adopt:${input.sessionToken}`)
        return { ok: true }
      },
    })
    assert.equal(adopted, 'adopted')
    assert.deepEqual(calls, [DEV_SESSION_PATH, `adopt:${jwt}`])

    const skipped = await maybeAdoptDevSession({
      dev: false,
      hostname: '127.0.0.1',
      hasDurableSession: false,
      fetch: async () => {
        throw new Error('must not fetch')
      },
      adopt: async () => {
        throw new Error('must not adopt')
      },
    })
    assert.equal(skipped, 'skipped')
  })

  it('maybeAdopt skips expired access plus a short refresh stub', async () => {
    const expired = jwtWithExp(Math.floor(Date.now() / 1000) - 10)
    const adopted = await maybeAdoptDevSession({
      dev: true,
      hostname: '127.0.0.1',
      hasDurableSession: false,
      fetch: async () =>
        ({
          ok: true,
          json: async () => ({ sessionToken: expired, refreshToken: stubRefresh }),
        }) as Response,
      adopt: async () => {
        throw new Error('must not adopt stub refresh')
      },
    })
    assert.equal(adopted, 'missing')
  })

  it('maybeAdopt skips a file that only has a mock token', async () => {
    const adopted = await maybeAdoptDevSession({
      dev: true,
      hostname: '127.0.0.1',
      hasDurableSession: false,
      fetch: async () =>
        ({
          ok: true,
          json: async () => ({ sessionToken: 'e2e-mock-session' }),
        }) as Response,
      adopt: async () => {
        throw new Error('must not adopt mock')
      },
    })
    assert.equal(adopted, 'missing')
  })

  it('adopts the file when memory already has a different live user', async () => {
    const fileTok = jwtWithExp(Math.floor(Date.now() / 1000) + 600, 'tester')
    const memoryTok = jwtWithExp(Math.floor(Date.now() / 1000) + 600, 'phone')
    const calls: string[] = []
    const adopted = await maybeAdoptDevSession({
      dev: true,
      hostname: '127.0.0.1',
      memoryToken: memoryTok,
      fetch: async () =>
        ({
          ok: true,
          json: async () => ({ sessionToken: fileTok, refreshToken: durableRefresh }),
        }) as Response,
      adopt: async (input) => {
        calls.push(input.sessionToken)
        return { ok: true }
      },
    })
    assert.equal(adopted, 'adopted')
    assert.deepEqual(calls, [fileTok])
    const same = await maybeAdoptDevSession({
      dev: true,
      hostname: '127.0.0.1',
      memoryToken: fileTok,
      fetch: async () =>
        ({
          ok: true,
          json: async () => ({ sessionToken: fileTok, refreshToken: durableRefresh }),
        }) as Response,
      adopt: async () => {
        throw new Error('must not adopt the same user')
      },
    })
    assert.equal(same, 'skipped')
  })

  it('maybeSave posts tokens; logout DELETEs the shared file', async () => {
    const posts: string[] = []
    const methods: string[] = []
    const saved = await maybeSaveDevSession({
      dev: true,
      hostname: 'localhost',
      sessionToken: jwt,
      refreshToken: durableRefresh,
      fetch: async (_url, init) => {
        methods.push(String(init?.method || 'GET'))
        posts.push(String(init?.body || ''))
        return { ok: true } as Response
      },
    })
    assert.equal(saved, 'saved')
    assert.match(posts[0] || '', /e30/)

    const skipped = await maybeSaveDevSession({
      dev: true,
      hostname: 'localhost',
      sessionToken: 'e2e-mock-session',
      fetch: async () => {
        throw new Error('must not post')
      },
    })
    assert.equal(skipped, 'skipped')

    assert.equal(
      shouldClearDevSession({ dev: true, hostname: '127.0.0.1' }),
      true,
    )
    assert.equal(
      shouldClearDevSession({ dev: false, hostname: '127.0.0.1' }),
      false,
    )
    const cleared = await maybeClearDevSession({
      dev: true,
      hostname: '127.0.0.1',
      fetch: async (_url, init) => {
        methods.push(String(init?.method || 'GET'))
        return { ok: true } as Response
      },
    })
    assert.equal(cleared, 'cleared')
    assert.deepEqual(methods, ['POST', 'DELETE'])
    const skippedClear = await maybeClearDevSession({
      dev: true,
      hostname: 'example.com',
      fetch: async () => {
        throw new Error('must not delete off loopback')
      },
    })
    assert.equal(skippedClear, 'skipped')
  })

  it('emu native clear deletes the shared file', () => {
    assert.equal(
      shouldClearEmuNativeSession({
        androidShell: true,
        nativeAvailable: true,
      }),
      true,
    )
    let cleared = false
    assert.equal(
      maybeClearEmuNativeSession({
        androidShell: true,
        nativeAvailable: true,
        clearNative: () => {
          cleared = true
          return true
        },
      }),
      'cleared',
    )
    assert.equal(cleared, true)
    assert.equal(
      maybeClearEmuNativeSession({
        androidShell: true,
        nativeAvailable: false,
        clearNative: () => {
          throw new Error('must not clear when native is off')
        },
      }),
      'skipped',
    )
  })

  it('App wires the loopback bridge and does not mention mock e2e auth', () => {
    const src = readAppSource()
    assert.match(src, /installDevTestAuthBridge/)
    assert.doesNotMatch(src, /e2e-mock-session/)
  })

  it('bridge calls refresh after adopt; live access skips the network', () => {
    const src = readFileSync(join(here, 'devSession.ts'), 'utf8')
    assert.match(src, /memoryToken: getCloudSessionToken/)
    assert.match(src, /sessionTokensDifferentUser/)
    assert.match(src, /maybeAdoptDevSession[\s\S]*hostProbeRefreshSession/)
    assert.match(
      src,
      /hostProbeRefreshSession\(\)[\s\S]*maybeAdoptEmuNativeSession/,
    )
    assert.match(src, /maybeApplyNativeDevLlmKey/)
    assert.match(src, /isMacShell/)
    assert.match(src, /isEmuNativeSessionEnabled/)
    assert.match(src, /isDurableDevSessionToken/)
    assert.match(src, /isE2eAuthMockActive/)
    assert.match(
      src,
      /hostProbeRefreshSession\(\)[\s\S]*persistCurrentDevSession\(\)/,
    )
    assert.match(
      src,
      /if \(!token\) \{\s*\/\/ Empty in-memory session must not DELETE the shared file/,
    )
    assert.doesNotMatch(
      src,
      /if \(!token\) \{\s*void clearSharedDevSession\(\)/,
    )
    assert.doesNotMatch(src, /cloudEnabled: isCloudEnabled/)
    const logoutSrc = readFileSync(
      join(here, 'cloud/providers/api-client.ts'),
      'utf8',
    )
    assert.match(
      logoutSrc,
      /setCloudRefreshToken\(null, 'logout'\)\s*await clearSharedDevSession\(\)/,
    )
  })
})
