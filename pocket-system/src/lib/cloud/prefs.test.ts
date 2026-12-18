import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  clearCloudLocalState,
  getCloudRefreshToken,
  getCloudSessionToken,
  getLastPhone,
  loadCachedCloudAccount,
  loadCloudUiPrefs,
  migrateCloudUiPrefsForLoginOwnership,
  saveCachedCloudAccount,
  saveCloudUiPrefs,
  readReturnedRefreshToken,
  applyNativeRefreshedSession,
  applyReturnedCloudTokens,
  getLastSessionEnd,
  sessionEndUserMessage,
  setAccessTestMaxAgeSec,
  setCloudRefreshToken,
  setCloudSessionToken,
  setLastPhone,
  ACCESS_TEST_MAX_AGE_SEC,
  isAccessTestMaxAgeEnabled,
  sessionAccessStillLive,
} from './prefs.ts'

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

afterEach(() => {
  memory.clear()
})

describe('cloud prefs login ownership', () => {
  it('defaults privacyAccepted false and userMode standard', () => {
    installLocalStorageMock()
    const prefs = loadCloudUiPrefs()
    assert.equal(prefs.enabled, false)
    assert.equal(prefs.privacyAccepted, false)
    assert.equal(prefs.userMode, 'standard')
  })

  it('turns enabled on when session exists', () => {
    installLocalStorageMock()
    saveCloudUiPrefs({
      enabled: false,
      privacyAccepted: true,
      userMode: 'geek',
    })
    setCloudSessionToken('sess-1')
    const next = migrateCloudUiPrefsForLoginOwnership()
    assert.equal(next.enabled, true)
    assert.equal(next.privacyAccepted, true)
    assert.equal(next.userMode, 'geek')
    assert.equal(loadCloudUiPrefs().enabled, true)
  })

  it('reads camelCase or snake_case refresh from a login body', () => {
    assert.equal(readReturnedRefreshToken({ refreshToken: 'R'.repeat(64) })?.length, 64)
    assert.equal(readReturnedRefreshToken({ refresh_token: 'S'.repeat(64) })?.length, 64)
    assert.equal(readReturnedRefreshToken({ refreshToken: 'C'.repeat(37) })?.length, 37)
    assert.equal(readReturnedRefreshToken({ refreshToken: '' }), null)
    assert.equal(readReturnedRefreshToken({ refreshToken: 'short-refresh' }), null)
    assert.equal(readReturnedRefreshToken(null), null)
  })

  it('keeps access only when login also returns a durable refresh', () => {
    installLocalStorageMock()
    const types: string[] = []
    Object.defineProperty(globalThis, 'window', {
      value: {
        addEventListener() {},
        dispatchEvent(ev: Event) {
          types.push(ev.type)
          return true
        },
      },
      configurable: true,
    })
    assert.equal(
      applyReturnedCloudTokens({
        token: 'access-token-1',
        refreshToken: 'R'.repeat(64),
      }),
      true,
    )
    assert.equal(getCloudSessionToken(), 'access-token-1')
    assert.equal(getCloudRefreshToken()?.length, 64)
    assert.equal(types.filter((t) => t === 'sepzap-cloud-session').length, 1)

    setCloudSessionToken('old-access')
    setCloudRefreshToken('R'.repeat(64))
    assert.equal(
      applyReturnedCloudTokens({
        token: 'new-access',
        refresh_token: 'short-refresh',
      }),
      false,
    )
    assert.equal(getCloudSessionToken(), null)
    assert.equal(getCloudRefreshToken(), null)
  })

  it('notifies session listeners after refresh is stored', () => {
    installLocalStorageMock()
    const types: string[] = []
    const windowMock = {
      addEventListener() {},
      dispatchEvent(ev: Event) {
        types.push(ev.type)
        return true
      },
    }
    Object.defineProperty(globalThis, 'window', {
      value: windowMock,
      configurable: true,
    })
    setCloudSessionToken('sess-1')
    const afterSession = types.filter((t) => t === 'sepzap-cloud-session').length
    setCloudRefreshToken('R'.repeat(64))
    const afterRefresh = types.filter((t) => t === 'sepzap-cloud-session').length
    assert.ok(afterSession >= 1)
    assert.ok(afterRefresh > afterSession)
  })

  it('stores refresh token and last phone, then clears them', () => {
    installLocalStorageMock()
    setCloudRefreshToken('refresh-1')
    setLastPhone('13800138000')
    assert.equal(getCloudRefreshToken(), 'refresh-1')
    assert.equal(getLastPhone(), '13800138000')
    clearCloudLocalState()
    assert.equal(getCloudRefreshToken(), null)
    assert.equal(getLastPhone(), null)
  })

  it('caches account only while a session token exists', () => {
    installLocalStorageMock()
    const account = {
      id: 'u1',
      email: 'a@b.c',
      plan: 'plus',
      quotaLimit: 1,
      quotaUsed: 0,
      quotaRemaining: 1,
      quotaPeriodEnd: 1_777_766_400_000,
      hasDiagnosticConsent: false,
    }
    saveCachedCloudAccount(account)
    assert.equal(loadCachedCloudAccount(), null)
    setCloudSessionToken('sess-1')
    saveCachedCloudAccount({
      ...account,
      phone: '+8613600136001',
      displayName: '阿饼',
    })
    assert.equal(loadCachedCloudAccount()?.email, 'a@b.c')
    assert.equal(loadCachedCloudAccount()?.quotaPeriodEnd, 1_777_766_400_000)
    assert.equal(loadCachedCloudAccount()?.phone, '+8613600136001')
    assert.equal(loadCachedCloudAccount()?.displayName, '阿饼')
    setCloudSessionToken(null)
    assert.equal(loadCachedCloudAccount(), null)
  })

  it('caches a phone-only account without email', () => {
    installLocalStorageMock()
    setCloudSessionToken('sess-phone')
    saveCachedCloudAccount({
      id: 'u-phone',
      email: '',
      phone: '+8613600136001',
      plan: 'free',
      quotaLimit: 1,
      quotaUsed: 0,
      quotaRemaining: 1,
      hasDiagnosticConsent: false,
    })
    const cached = loadCachedCloudAccount()
    assert.equal(cached?.id, 'u-phone')
    assert.equal(cached?.email, '')
    assert.equal(cached?.phone, '+8613600136001')
  })

  it('session_cleared debug snapshot remembers secrets present before the wipe', async () => {
    installLocalStorageMock()
    setCloudSessionToken('sess-keep')
    setCloudRefreshToken('refresh-keep')
    // Warm the debug module so the async emit is not racing other files' first import.
    await import('./loginDebug.ts')
    setCloudSessionToken(null, 'unit_clear')
    const { listIssues } = await import('../diagnostics/issueJournal.ts')
    const deadline = Date.now() + 1000
    let row: ReturnType<typeof listIssues>[number] | undefined
    while (Date.now() < deadline) {
      row = listIssues().find(
        (item) =>
          item.tags.includes('session') && item.message.includes('unit_clear'),
      )
      if (row) break
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    assert.ok(row, 'expected session_cleared journal row')
    assert.match(String(row.formatted), /"hasSession":true/)
    assert.match(String(row.formatted), /"hasRefresh":true/)
    assert.doesNotMatch(String(row.formatted), /sess-keep/)
    assert.doesNotMatch(String(row.formatted), /refresh-keep/)
  })

  it('persists a sign-out reason except logout', () => {
    installLocalStorageMock()
    setCloudSessionToken('sess-keep')
    setCloudSessionToken(null, 'refresh_rejected')
    assert.equal(getLastSessionEnd()?.reason, 'refresh_rejected')
    setCloudSessionToken('sess-back')
    assert.equal(getLastSessionEnd(), null)
    setCloudSessionToken(null, 'logout')
    assert.equal(getLastSessionEnd(), null)
  })

  it('maps session-end reasons to user copy and hides logout', () => {
    const t = (key: string) => key
    assert.equal(sessionEndUserMessage('logout', t), '')
    assert.equal(
      sessionEndUserMessage('refresh_rejected', t),
      'settings.cloud.sessionEnd.refreshRejected',
    )
    assert.equal(
      sessionEndUserMessage('retry_unauthorized', t),
      'settings.cloud.sessionEnd.retryUnauthorized',
    )
    assert.equal(sessionEndUserMessage('unknown_reason', t), 'settings.cloud.sessionEnd.generic')
  })

  it('native refresh write-back updates JS tickets', () => {
    installLocalStorageMock()
    const refresh = 'N'.repeat(32)
    assert.equal(
      applyNativeRefreshedSession({
        sessionToken: 'native-access',
        refreshToken: refresh,
      }),
      true,
    )
    assert.equal(getCloudSessionToken(), 'native-access')
    assert.equal(getCloudRefreshToken(), refresh)
    assert.equal(getLastSessionEnd(), null)
  })

  it('test max-age treats a freshly written access as expired after the local window', () => {
    installLocalStorageMock()
    const header = Buffer.from('{"alg":"none"}').toString('base64url')
    const payload = Buffer.from(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url')
    const live = `${header}.${payload}.x`
    setCloudSessionToken(live)
    setAccessTestMaxAgeSec(ACCESS_TEST_MAX_AGE_SEC)
    assert.equal(sessionAccessStillLive(live), true)
    const issued = Number(memory.get('sepzok.cloud.accessIssuedAt'))
    assert.ok(issued > 0)
    memory.set('sepzok.cloud.accessIssuedAt', String(issued - (ACCESS_TEST_MAX_AGE_SEC + 1) * 1000))
    assert.equal(sessionAccessStillLive(live), false)
  })

  it('developer access test max-age defaults off', () => {
    installLocalStorageMock()
    assert.equal(isAccessTestMaxAgeEnabled(), false)
    setAccessTestMaxAgeSec(ACCESS_TEST_MAX_AGE_SEC)
    assert.equal(isAccessTestMaxAgeEnabled(), true)
    setAccessTestMaxAgeSec(0)
    assert.equal(isAccessTestMaxAgeEnabled(), false)
  })

  it('keeps enabled when set before session (login in progress)', () => {
    installLocalStorageMock()
    saveCloudUiPrefs({
      enabled: true,
      privacyAccepted: false,
      userMode: 'standard',
    })
    setCloudSessionToken(null)
    const next = migrateCloudUiPrefsForLoginOwnership()
    assert.equal(next.enabled, true)
  })
})
