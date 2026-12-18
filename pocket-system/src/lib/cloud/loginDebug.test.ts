import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { clearIssueJournal, listIssues, subscribeIssueJournal } from '../diagnostics/issueJournal.ts'
import {
  beginLoginDebugAttempt,
  collectSessionDebugSnapshot,
  reportLoginDebug,
  reportSessionBootDebug,
  reportSessionDebug,
  shouldUploadLoginDebug,
} from './loginDebug.ts'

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
})

afterEach(() => {
  clearIssueJournal()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('loginDebug', () => {
  it('records local journal with cloud_login tag and never embeds password', () => {
    const attemptId = beginLoginDebugAttempt()
    reportLoginDebug({
      phase: 'sign_in',
      code: 'login_failed',
      message: 'Cannot read properties of undefined (reading authInstance)',
      attemptId,
    })
    const issues = listIssues()
    assert.ok(issues.length >= 1)
    const last = issues[issues.length - 1]!
    assert.equal(last.kind, 'cloud')
    assert.equal(last.level, 'error')
    assert.ok(last.tags.includes('cloud_login'))
    assert.ok(last.tags.includes('sign_in'))
    assert.match(last.message, /sign_in/)
    const blob = JSON.stringify(last)
    assert.doesNotMatch(blob, /"password"/i)
    assert.doesNotMatch(blob, /secretpass/i)
  })

  it('uploads failures only', () => {
    assert.equal(
      shouldUploadLoginDebug({ phase: 'sign_in', message: 'proxy_login_start' }),
      false,
    )
    assert.equal(
      shouldUploadLoginDebug({ phase: 'fetch_me', message: 'proxy_login_ok' }),
      false,
    )
    assert.equal(
      shouldUploadLoginDebug({
        phase: 'sign_in',
        code: 'login_failed',
        status: 401,
        message: '用户名或密码不正确',
      }),
      true,
    )
  })

  it('session snapshot is flags only and never embeds token strings', () => {
    mockLocalStorage({
      'sepzok.cloud.sessionToken': 'sess-secret-value',
      'sepzok.cloud.refreshToken': 'refresh-secret-value',
      'sepzok.cloud.prefs.v1': JSON.stringify({ enabled: true }),
    })
    const snap = collectSessionDebugSnapshot()
    assert.equal(snap.hasSession, true)
    assert.equal(snap.hasRefresh, true)
    assert.equal(snap.lsSession, true)
    assert.equal(typeof snap.hasHostBridge, 'boolean')
    const blob = JSON.stringify(snap)
    assert.doesNotMatch(blob, /sess-secret-value/)
    assert.doesNotMatch(blob, /refresh-secret-value/)
    assert.doesNotMatch(blob, /"token"/)
  })

  it('journals session_cleared as an uploadable event', () => {
    reportSessionDebug({
      phase: 'session',
      code: 'session_cleared',
      reason: 'refresh_rejected',
    })
    const row = listIssues().find((i) => i.tags.includes('session'))
    assert.ok(row)
    assert.equal(row.level, 'error')
    assert.match(row.message, /session_cleared/)
    assert.equal(
      shouldUploadLoginDebug({
        phase: 'session',
        code: 'session_cleared',
        reason: 'refresh_rejected',
      }),
      true,
    )
    assert.equal(
      shouldUploadLoginDebug({ phase: 'boot', reason: 'boot_signed' }),
      false,
    )
    const blob = JSON.stringify(row)
    assert.doesNotMatch(blob, /sess-secret/)
    assert.doesNotMatch(blob, /Bearer /)
  })

  it('finishes iOS boot diagnostics when restoring a session to Keychain fails', async (t) => {
    mockLocalStorage({
      'sepzok.cloud.sessionToken': 'session-fixture',
      'sepzok.cloud.refreshToken': 'refresh-fixture',
    })
    const calls: string[] = []
    const ios = {
      secureStoreRpc(_token: string, method: string) {
        calls.push(method)
        // Bound the failure so a recursive reporter fails the test instead of hanging Node.
        if (calls.length > 4) {
          return JSON.stringify({ ok: true, status: 200, body: { value: 'unexpected' } })
        }
        if (method === 'set') {
          return JSON.stringify({ ok: false, status: 500, body: { error: 'write failed' } })
        }
        return JSON.stringify({ ok: true, status: 200, body: { missing: true } })
      },
    }
    for (const [key, value] of Object.entries({
      location: new URL('sepzok://appassets.sepzok.runtime/index.html'),
      window: { __sepzokHostBridgeToken: 'test', SepzokIos: ios },
    })) {
      const old = Object.getOwnPropertyDescriptor(globalThis, key)
      t.after(() => {
        if (old) Object.defineProperty(globalThis, key, old)
        else Reflect.deleteProperty(globalThis, key)
      })
      Object.defineProperty(globalThis, key, { configurable: true, value })
    }
    const reported = new Promise<void>((resolve) => {
      const unsubscribe = subscribeIssueJournal(() => {
        if (listIssues().filter((row) => row.tags.includes('store')).length === 2) resolve()
      })
      t.after(unsubscribe)
    })
    reportSessionBootDebug()
    await reported
    assert.deepEqual(calls, ['get', 'set', 'get', 'set'])
    const issues = listIssues()
    assert.ok(issues.some((row) => row.tags.includes('boot')))
    assert.ok(issues.some((row) => row.message.includes('store_unreadable')))
    assert.doesNotMatch(JSON.stringify(issues), /session-fixture|refresh-fixture/)
  })

  it('does not journal raw cloud session storage key names', () => {
    reportSessionDebug({
      phase: 'store',
      code: 'store_unreadable',
      reason: 'sepzok.cloud.sessionToken',
    })
    const blob = JSON.stringify(listIssues())
    assert.doesNotMatch(blob, /(?:pocket|zaoget|sepzap)\.cloud\.(sessionToken|refreshToken)/)
    assert.match(blob, /store_unreadable/)
  })

  it('still journals when online upload is skipped', () => {
    assert.doesNotThrow(() =>
      reportLoginDebug({
        phase: 'ui',
        message: 'login failed banner',
        attemptId: 'att_offline',
      }),
    )
    const row = listIssues().find((i) => i.tags.includes('cloud_login'))
    assert.ok(row)
    assert.equal(row.level, 'debug')
  })
})
