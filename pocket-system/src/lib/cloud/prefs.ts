import type { CloudAccount, CloudUiPrefs, UserMode } from './types.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import {
  hostSecretGet,
  hostSecretRemove,
  hostSecretSet,
} from '../durableStore/secureKv.ts'
import { accessSessionStillLive } from './tokenExpiry.ts'
import { LAST_PHONE_KEY } from '../storageKeys.ts'
import {
  CLOUD_REFRESH_TOKEN_KEY,
  CLOUD_SESSION_TOKEN_KEY,
} from './sessionKeys.ts'

export { LAST_PHONE_KEY }

const PREFS_KEY = 'sepzok.cloud.prefs.v1'
const SESSION_KEY = CLOUD_SESSION_TOKEN_KEY
const REFRESH_KEY = CLOUD_REFRESH_TOKEN_KEY
const BACKEND_SESSIONS_KEY = 'sepzok.cloud.backendSessions.v1'
const SERVICE_KEY = 'sepzok.cloud.service.v1'
const ACCOUNT_KEY = 'sepzok.cloud.account.v1'
const CONSENT_KEY = 'sepzok.cloud.diagnosticConsentToken'
const SESSION_DETAILS_CONSENT_KEY = 'sepzok.cloud.sessionDetailsConsentToken'
const ACCESS_ISSUED_AT_KEY = 'sepzok.cloud.accessIssuedAt'
const ACCESS_TEST_MAX_AGE_KEY = 'sepzok.cloud.accessTestMaxAgeSec'
const SESSION_END_KEY = 'sepzok.cloud.sessionEnd.v1'

/** Developer-only: treat access as expired after this many seconds. 0 = off. */
export const ACCESS_TEST_MAX_AGE_SEC = 120

export type SessionEndRecord = {
  reason: string
  at: number
}

export { ACCOUNT_KEY as CLOUD_ACCOUNT_CACHE_KEY }

function normalizeUserMode(value: unknown): UserMode {
  return value === 'geek' ? 'geek' : 'standard'
}

export function loadCloudUiPrefs(): CloudUiPrefs {
  try {
    const raw = hostStorageGet(PREFS_KEY)
    if (!raw) return { enabled: false, privacyAccepted: false, userMode: 'standard' }
    const parsed = JSON.parse(raw) as Partial<CloudUiPrefs>
    return {
      enabled: parsed.enabled === true,
      privacyAccepted: parsed.privacyAccepted === true,
      userMode: normalizeUserMode(parsed.userMode),
    }
  } catch {
    return { enabled: false, privacyAccepted: false, userMode: 'standard' }
  }
}

export function saveCloudUiPrefs(prefs: CloudUiPrefs): void {
  const next: CloudUiPrefs = {
    enabled: prefs.enabled === true,
    privacyAccepted: prefs.privacyAccepted === true,
    userMode: normalizeUserMode(prefs.userMode),
  }
  hostStorageSet(PREFS_KEY, JSON.stringify(next))
  notifyCloudSessionChanged()
}

// In-flight account reads survive rotation of the same session, never a
// logout or a new sign-in (even when the same account signs in again).
let accountGeneration = 0
export function cloudAccountGeneration(): number {
  return accountGeneration
}

export function getCloudSessionToken(): string | null {
  return hostSecretGet(SESSION_KEY)
}

export const CLOUD_SESSION_CHANGED_EVENT = 'sepzap-cloud-session'

function notifyCloudSessionChanged() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(CLOUD_SESSION_CHANGED_EVENT))
}

function peekActiveBackendId(): string | null {
  try {
    const raw = hostStorageGet(SERVICE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as {
      profile?: string
      activeSelfhostId?: string
    }
    if (parsed.profile === 'official') return 'cloud-official'
    if (parsed.profile === 'selfhost') {
      const id =
        typeof parsed.activeSelfhostId === 'string' ? parsed.activeSelfhostId.trim() : ''
      return id ? `cloud-selfhost:${id}` : 'cloud-selfhost:default'
    }
    return null
  } catch {
    return null
  }
}

function writeBackendSessionMap(token: string | null): void {
  const backendId = peekActiveBackendId()
  if (!backendId) return
  try {
    const raw = hostStorageGet(BACKEND_SESSIONS_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
    if (!token) {
      delete map[backendId]
    } else {
      const prev =
        map[backendId] && typeof map[backendId] === 'object'
          ? (map[backendId] as Record<string, unknown>)
          : {}
      map[backendId] = {
        token,
        refreshToken:
          durableBackendRefresh(hostSecretGet(REFRESH_KEY)) ||
          durableBackendRefresh(prev.refreshToken) ||
          null,
      }
    }
    hostStorageSet(BACKEND_SESSIONS_KEY, JSON.stringify(map))
  } catch {
    /* ignore quota / private mode */
  }
}

function peekHadSecrets(): { hasSession: boolean; hasRefresh: boolean } {
  let hasSession = false
  let hasRefresh = false
  try {
    hasSession = Boolean(hostSecretGet(SESSION_KEY))
  } catch {
    /* ignore */
  }
  try {
    hasRefresh = Boolean(hostSecretGet(REFRESH_KEY))
  } catch {
    /* ignore */
  }
  return { hasSession, hasRefresh }
}

function emitSessionDebug(
  phase: 'session' | 'store',
  code: string,
  reason: string,
  before?: { hasSession: boolean; hasRefresh: boolean },
): void {
  void import('./loginDebug.ts')
    .then((m) => {
      const snapshot = m.collectSessionDebugSnapshot()
      if (before) {
        snapshot.hasSession = before.hasSession
        snapshot.hasRefresh = before.hasRefresh
      }
      m.reportSessionDebug({ phase, code, reason, snapshot })
    })
    .catch(() => {
      /* debug must not break session writes */
    })
}

export function setCloudSessionToken(token: string | null, reason?: string): void {
  if (!token) {
    const before = peekHadSecrets()
    const endReason = reason || 'setCloudSessionToken(null)'
    emitSessionDebug(
      'session',
      'session_cleared',
      endReason,
      before,
    )
    if (endReason !== 'logout') persistSessionEnd(endReason)
    else clearSessionEnd()
    hostSecretRemove(SESSION_KEY)
    hostSecretRemove(ACCOUNT_KEY)
    hostStorageRemove(ACCESS_ISSUED_AT_KEY)
  } else {
    hostSecretSet(SESSION_KEY, token)
    stampAccessIssuedAt()
    clearSessionEnd()
  }
  if (!token || (reason !== 'refresh' && reason !== 'native_refresh')) accountGeneration++
  writeBackendSessionMap(token)
  notifyCloudSessionChanged()
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined
}

function optionalNumberOrNull(value: unknown): number | null | undefined {
  if (value === null) return null
  return typeof value === 'number' ? value : undefined
}

function optionalStringOrNull(value: unknown): string | null | undefined {
  if (value === null) return null
  return typeof value === 'string' ? value : undefined
}

function parseCachedAccount(raw: unknown): CloudAccount | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (typeof o.id !== 'string' || !o.id.trim()) return null
  const email = typeof o.email === 'string' ? o.email.trim() : ''
  const phone =
    typeof o.phone === 'string' && o.phone.trim() ? o.phone.trim() : undefined
  if (!email && !phone) return null
  return {
    id: o.id.trim(),
    email,
    phone,
    displayName:
      typeof o.displayName === 'string' && o.displayName.trim()
        ? o.displayName.trim()
        : undefined,
    plan: typeof o.plan === 'string' ? o.plan : '',
    quotaLimit: typeof o.quotaLimit === 'number' ? o.quotaLimit : 0,
    quotaUsed: typeof o.quotaUsed === 'number' ? o.quotaUsed : 0,
    quotaRemaining: typeof o.quotaRemaining === 'number' ? o.quotaRemaining : 0,
    quotaPeriodEnd:
      typeof o.quotaPeriodEnd === 'number' ? o.quotaPeriodEnd : undefined,
    hasDiagnosticConsent: o.hasDiagnosticConsent === true,
    accountStatus: o.accountStatus === 'disabled' ? 'disabled' : 'active',
    backupSlotLimit: optionalNumber(o.backupSlotLimit),
    backupSlotLimitOverride: optionalNumberOrNull(o.backupSlotLimitOverride),
    llmConfigSetId: optionalStringOrNull(o.llmConfigSetId),
    llmModelGroupId: optionalStringOrNull(o.llmModelGroupId),
  }
}

/** Last successful /v1/me or login user. Null unless a session token exists. */
export function loadCachedCloudAccount(): CloudAccount | null {
  if (!getCloudSessionToken()) return null
  try {
    const raw = hostSecretGet(ACCOUNT_KEY)
    if (!raw) return null
    return parseCachedAccount(JSON.parse(raw))
  } catch {
    return null
  }
}

/** Persist account snapshot. Does not notify — token writes already do. */
export function saveCachedCloudAccount(account: CloudAccount | null): void {
  if (!account || !getCloudSessionToken()) {
    hostSecretRemove(ACCOUNT_KEY)
    return
  }
  hostSecretSet(
    ACCOUNT_KEY,
    JSON.stringify({
      id: account.id,
      email: account.email,
      phone: account.phone,
      displayName: account.displayName,
      plan: account.plan,
      quotaLimit: account.quotaLimit,
      quotaUsed: account.quotaUsed,
      quotaRemaining: account.quotaRemaining,
      quotaPeriodEnd: account.quotaPeriodEnd,
      hasDiagnosticConsent: account.hasDiagnosticConsent,
      accountStatus: account.accountStatus,
      backupSlotLimit: account.backupSlotLimit,
      backupSlotLimitOverride: account.backupSlotLimitOverride,
      llmConfigSetId: account.llmConfigSetId,
      llmModelGroupId: account.llmModelGroupId,
    }),
  )
  void import('./pointsGate.ts').then((m) => m.notifyPointsGate())
}

export function subscribeCloudSession(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(CLOUD_SESSION_CHANGED_EVENT, listener)
  return () => window.removeEventListener(CLOUD_SESSION_CHANGED_EVENT, listener)
}

export function getCloudRefreshToken(): string | null {
  return hostSecretGet(REFRESH_KEY)
}

/** Login JSON may use camelCase or CloudBase snake_case. */
export function readReturnedRefreshToken(data: {
  refreshToken?: unknown
  refresh_token?: unknown
} | null | undefined): string | null {
  if (!data) return null
  for (const value of [data.refreshToken, data.refresh_token]) {
    const durable = durableBackendRefresh(value)
    if (durable) return durable
  }
  return null
}

/** Persist access only when the login body also has a durable refresh. */
export function applyReturnedCloudTokens(data: {
  token?: unknown
  refreshToken?: unknown
  refresh_token?: unknown
} | null | undefined): boolean {
  const token = typeof data?.token === 'string' ? data.token.trim() : ''
  const refresh = readReturnedRefreshToken(data)
  if (!token || !refresh) {
    if (token) setCloudSessionToken(null, 'login_no_refresh')
    setCloudRefreshToken(null, 'login_no_refresh')
    return false
  }
  hostSecretSet(SESSION_KEY, token)
  hostSecretSet(REFRESH_KEY, refresh)
  stampAccessIssuedAt()
  clearSessionEnd()
  accountGeneration++
  writeBackendSessionMap(token)
  notifyCloudSessionChanged()
  return true
}

function durableBackendRefresh(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text.length < 32) return null
  const lower = text.toLowerCase()
  return lower === 'null' || lower === 'undefined' ? null : text
}

export function setCloudRefreshToken(token: string | null, reason?: string): void {
  if (!token) {
    const before = peekHadSecrets()
    emitSessionDebug(
      'session',
      'refresh_cleared',
      reason || 'setCloudRefreshToken(null)',
      before,
    )
    hostSecretRemove(REFRESH_KEY)
  } else {
    hostSecretSet(REFRESH_KEY, token)
  }
  const session = getCloudSessionToken()
  if (session) writeBackendSessionMap(session)
  notifyCloudSessionChanged()
}

function stampAccessIssuedAt(): void {
  hostStorageSet(ACCESS_ISSUED_AT_KEY, String(Date.now()))
}

export function getAccessIssuedAtMs(): number | null {
  const raw = hostStorageGet(ACCESS_ISSUED_AT_KEY)
  if (!raw) return null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function getAccessTestMaxAgeSec(): number {
  const raw = hostStorageGet(ACCESS_TEST_MAX_AGE_KEY)
  if (!raw) return 0
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function setAccessTestMaxAgeSec(sec: number): void {
  if (!Number.isFinite(sec) || sec <= 0) {
    hostStorageRemove(ACCESS_TEST_MAX_AGE_KEY)
    return
  }
  hostStorageSet(ACCESS_TEST_MAX_AGE_KEY, String(Math.floor(sec)))
}

export function isAccessTestMaxAgeEnabled(): boolean {
  return getAccessTestMaxAgeSec() > 0
}

/** Live JWT and, if the developer test hook is on, still inside the local max age. */
export function sessionAccessStillLive(
  token: string | null = getCloudSessionToken(),
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  return accessSessionStillLive(token, nowSec, {
    issuedAtMs: getAccessIssuedAtMs(),
    testMaxAgeSec: getAccessTestMaxAgeSec(),
  })
}

function persistSessionEnd(reason: string): void {
  const text = String(reason || '').trim()
  if (!text) return
  hostStorageSet(
    SESSION_END_KEY,
    JSON.stringify({ reason: text.slice(0, 80), at: Date.now() } satisfies SessionEndRecord),
  )
}

export function clearSessionEnd(): void {
  hostStorageRemove(SESSION_END_KEY)
}

export function getLastSessionEnd(): SessionEndRecord | null {
  try {
    const raw = hostStorageGet(SESSION_END_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SessionEndRecord>
    if (typeof parsed.reason !== 'string' || !parsed.reason.trim()) return null
    return {
      reason: parsed.reason.trim().slice(0, 80),
      at: typeof parsed.at === 'number' ? parsed.at : 0,
    }
  } catch {
    return null
  }
}

/** User-facing copy for a persisted sign-out. Empty for logout / unknown. */
export function sessionEndUserMessage(
  reason: string | null | undefined,
  t: (key: string) => string,
): string {
  const id = String(reason || '').trim()
  if (!id || id === 'logout') return ''
  if (id === 'refresh_rejected') return t('settings.cloud.sessionEnd.refreshRejected')
  if (id === 'retry_unauthorized' || id === 'me_unauthorized') {
    return t('settings.cloud.sessionEnd.retryUnauthorized')
  }
  if (id === 'store_unreadable') return t('settings.cloud.sessionEnd.storeUnreadable')
  if (id === 'login_no_refresh') return t('settings.cloud.sessionEnd.loginNoRefresh')
  if (id.startsWith('backend_')) return t('settings.cloud.sessionEnd.backend')
  return t('settings.cloud.sessionEnd.generic')
}

/** Native Studio refresh write-back. Does not adopt invite / home. */
export function applyNativeRefreshedSession(input: {
  sessionToken?: string
  refreshToken?: string | null
}): boolean {
  const token = String(input.sessionToken || '').trim()
  if (!token) return false
  setCloudSessionToken(token, 'native_refresh')
  const refresh = durableBackendRefresh(input.refreshToken)
  if (refresh) setCloudRefreshToken(refresh, 'native_refresh')
  return true
}

declare global {
  interface Window {
    __sepzokApplyNativeSession?: typeof applyNativeRefreshedSession
  }
}

export function installApplyNativeSession(): void {
  if (typeof window === 'undefined') return
  window.__sepzokApplyNativeSession = applyNativeRefreshedSession
}

export function getLastPhone(): string | null {
  return hostStorageGet(LAST_PHONE_KEY)
}

export function setLastPhone(phone: string | null): void {
  if (!phone) hostStorageRemove(LAST_PHONE_KEY)
  else hostStorageSet(LAST_PHONE_KEY, phone)
}

export function getStoredDiagnosticConsentToken(): string | null {
  return hostStorageGet(CONSENT_KEY)
}

export function setStoredDiagnosticConsentToken(token: string | null): void {
  if (!token) hostStorageRemove(CONSENT_KEY)
  else hostStorageSet(CONSENT_KEY, token)
}

export function getStoredSessionDetailsConsentToken(): string | null {
  return hostStorageGet(SESSION_DETAILS_CONSENT_KEY)
}

export function setStoredSessionDetailsConsentToken(token: string | null): void {
  if (!token) hostStorageRemove(SESSION_DETAILS_CONSENT_KEY)
  else hostStorageSet(SESSION_DETAILS_CONSENT_KEY, token)
}

export function clearCloudLocalState(): void {
  emitSessionDebug(
    'session',
    'session_cleared',
    'clearCloudLocalState',
    peekHadSecrets(),
  )
  persistSessionEnd('clearCloudLocalState')
  hostStorageRemove(PREFS_KEY)
  hostSecretRemove(SESSION_KEY)
  hostSecretRemove(REFRESH_KEY)
  hostSecretRemove(ACCOUNT_KEY)
  hostStorageRemove(LAST_PHONE_KEY)
  hostStorageRemove(CONSENT_KEY)
  hostStorageRemove(SESSION_DETAILS_CONSENT_KEY)
  hostStorageRemove(BACKEND_SESSIONS_KEY)
  hostStorageRemove(ACCESS_ISSUED_AT_KEY)
}

/**
 * Login owns online enablement: session without enabled → turn on.
 * Do NOT auto-clear enabled when there is no session — login must set
 * enabled=true before a token exists; clearing here caused
 * "线上服务未开启（account）" during proxy login.
 * Failed login / logout still call setCloudEnabled(false) explicitly.
 */
export function migrateCloudUiPrefsForLoginOwnership(): CloudUiPrefs {
  const prefs = loadCloudUiPrefs()
  const hasSession = Boolean(getCloudSessionToken())
  if (hasSession && !prefs.enabled) {
    const next: CloudUiPrefs = {
      enabled: true,
      privacyAccepted: prefs.privacyAccepted === true,
      userMode: normalizeUserMode(prefs.userMode),
    }
    saveCloudUiPrefs(next)
    return next
  }
  return prefs
}
