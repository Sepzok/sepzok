import type { CloudAccount, CloudFeature } from '../types.ts'
import { t } from '../../i18n/runtime.ts'
import { reportSessionDebug } from '../loginDebug.ts'
import {
  cloudAccountGeneration,
  getCloudRefreshToken,
  getCloudSessionToken as getToken,
  readReturnedRefreshToken,
  applyReturnedCloudTokens,
  saveCachedCloudAccount,
  sessionAccessStillLive,
  setCloudRefreshToken,
  setCloudSessionToken,
  subscribeCloudSession,
} from '../prefs.ts'
import {
  clearBackendSession,
  getBackendSession,
  getBackendSessionToken,
  setBackendSession,
} from '../backendSessions.ts'
import {
  getActiveCloudBackendId,
  getServiceProfile,
  officialBackendId,
  resolveBackendApiBase,
} from '../serviceProfile.ts'
import { parseOauthProviders } from '../oauthTransport.ts'
import { clearSharedDevSession } from '../../devSession.ts'
import { getOrCreateDeviceId } from '../deviceId.ts'
import {
  getSmsVerificationId,
  setSmsVerificationId,
} from '../smsVerification.ts'
import {
  CLIENT_PLATFORM_READ_CACHE_MS,
  PUBLIC_AUTH_CONFIG_FETCH_MS,
  createReadMemo,
} from '../readMemo.ts'
import {
  CloudApiError,
  CloudNotConfiguredError,
  requireCloud,
  requireRoutedCloud,
  getCloudApiBase,
  isCloudBuild,
} from '../commercial-core.ts'
import { ensureOfficialLegalAccepted } from '../../legal/reconsent.ts'
import { fetchCloudWithSessionRetry } from '../sessionAuth.ts'
import {
  ensureCloudRunReady,
  rememberCloudRunScaleToZero,
  rememberedCloudRunScaleToZero,
  resolveCloudRunReadyTarget,
} from '../holdReady.ts'

function tokenForRequest(backendId?: string): string | null {
  if (backendId) {
    const mapped = getBackendSessionToken(backendId)
    if (mapped) return mapped
    if (getActiveCloudBackendId() === backendId) return getToken()
    return null
  }
  return getToken()
}

/** GET /v1/me restores the signed-in page so it can ask for reconsent. */
export function isSessionIdentityRead(
  feature: string,
  path: string,
  method?: string,
): boolean {
  return (
    feature === 'account' &&
    path === '/v1/me' &&
    String(method || 'GET').toUpperCase() === 'GET'
  )
}

/** The actual destination can differ from both the active profile and the session owner. */
export function applyBusinessDeviceHeader(
  headers: Headers,
  base: string,
  officialBase: string | null,
  buildProvider: string | undefined,
  readDeviceId: () => string,
): void {
  // The international cell uses the Supabase provider. Never forward a caller's ID either.
  if (buildProvider?.trim() === 'supabase' && officialBase &&
      new URL(base).origin === new URL(officialBase).origin) {
    headers.delete('X-Device-Id')
  } else if (!headers.has('X-Device-Id')) {
    headers.set('X-Device-Id', readDeviceId())
  }
}

export async function businessApi<T>(
  feature: CloudFeature,
  path: string,
  init: RequestInit & { auth?: boolean; apiBase?: string; backendId?: string } = {},
): Promise<T> {
  const { apiBase: overrideBase, backendId, ...fetchInit } = init
  const base =
    typeof overrideBase === 'string'
      ? overrideBase.trim().replace(/\/$/, '') || null
      : getCloudApiBase()
  const method = String(fetchInit.method || 'GET').toUpperCase()
  // Login/register/public calls run before a session exists; do not require
  // "online enabled" (that flag is turned on by a successful login).
  if (init.auth === false) {
    if (!isCloudBuild()) {
      throw new CloudNotConfiguredError(feature)
    }
    if (!base) {
      throw new CloudNotConfiguredError(
        feature,
        t('errors.cloud.missingApiBase'),
      )
    }
  } else if (isSessionIdentityRead(feature, path, method)) {
    if (!isCloudBuild()) {
      throw new CloudNotConfiguredError(feature)
    }
    if (getServiceProfile() === 'offline') {
      throw new CloudNotConfiguredError(
        feature,
        t('errors.cloud.onlineDisabled', { feature }),
      )
    }
  } else if (backendId && tokenForRequest(backendId)) {
    await ensureOfficialLegalAccepted(feature, backendId)
    requireRoutedCloud(feature, backendId)
  } else {
    await ensureOfficialLegalAccepted(feature)
    requireCloud(feature)
  }
  if (!base) {
    throw new CloudNotConfiguredError(
      feature,
      t('errors.cloud.missingApiBase'),
    )
  }

  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  let accessToken: string | null = null
  if (init.auth !== false) {
    accessToken = tokenForRequest(backendId)
    if (!accessToken) {
      throw new CloudApiError(t('errors.cloud.loginRequired'), 401, 'unauthorized')
    }
    headers.set('Authorization', `Bearer ${accessToken}`)
  }
  applyBusinessDeviceHeader(
    headers,
    base,
    resolveBackendApiBase(officialBackendId()),
    import.meta.env?.VITE_CLOUD_PROVIDER,
    getOrCreateDeviceId,
  )

  const profile = getServiceProfile()
  const holdPath =
    path.startsWith('/v1/llm') ||
    path.startsWith('/v1/speech') ||
    path.startsWith('/v1/weixin-chat')
  if (holdPath && profile !== 'selfhost') {
    try {
      await fetchPublicAuthConfig()
    } catch {
      rememberCloudRunScaleToZero(base, false)
    }
  }
  const readyTarget = resolveCloudRunReadyTarget({
    path,
    backendId,
    serviceProfile: profile,
    cloudRunScaleToZero: rememberedCloudRunScaleToZero(base),
  })
  if (readyTarget) {
    await ensureCloudRunReady({
      kind: readyTarget.kind,
      base,
      enabled: readyTarget.enabled,
    })
    if (readyTarget.kind === 'mine') {
      try {
        const pub = await fetch(`${base}/v1/auth/public-config`, {
          signal: AbortSignal.timeout(PUBLIC_AUTH_CONFIG_FETCH_MS),
        })
        const data = (await pub.json()) as { cloudRunScaleToZero?: boolean }
        rememberCloudRunScaleToZero(base, data.cloudRunScaleToZero === true)
      } catch {
        /* keep mine default-on until public-config is readable */
      }
    }
  }

  let res: Response
  try {
    if (init.auth === false || path === '/v1/auth/refresh') {
      res = await fetch(`${base}${path}`, { ...fetchInit, headers })
    } else if (accessToken) {
      res = await fetchCloudWithSessionRetry({
        url: `${base}${path}`,
        init: { ...fetchInit, headers },
        accessToken,
        base,
        backendId,
        readAccessToken: () => tokenForRequest(backendId),
      })
    } else {
      throw new CloudApiError(t('errors.cloud.loginRequired'), 401, 'unauthorized')
    }
  } catch (err) {
    if (err instanceof CloudApiError) throw err
    throw new CloudApiError(
      t('errors.cloud.connectFailedWithLocalOk'),
      0,
      'network',
    )
  }

  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  if (!res.ok) {
    const msg =
      data &&
      typeof data === 'object' &&
      data !== null &&
      'message' in data &&
      typeof (data as { message: unknown }).message === 'string'
        ? (data as { message: string }).message
        : t('errors.cloud.httpError', { status: res.status })
    const code =
      data &&
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : undefined
    throw new CloudApiError(msg, res.status, code)
  }
  return data as T
}

/** Contract 7.1: quotaBonus is always returned. Missing or mistyped fields throw. */
export function parseQuotaBonus(raw: unknown): NonNullable<CloudAccount['quotaBonus']> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('account: invalid quotaBonus')
  }
  const o = raw as Record<string, unknown>
  const { reward, purchased, nextExpiryAt } = o
  if (typeof reward !== 'number' || !Number.isFinite(reward)) {
    throw new Error('account: invalid quotaBonus.reward')
  }
  if (typeof purchased !== 'number' || !Number.isFinite(purchased)) {
    throw new Error('account: invalid quotaBonus.purchased')
  }
  let expiry: number | null = null
  if (nextExpiryAt !== null) {
    if (typeof nextExpiryAt !== 'number' || !Number.isFinite(nextExpiryAt)) {
      throw new Error('account: invalid quotaBonus.nextExpiryAt')
    }
    expiry = nextExpiryAt
  }
  return { reward, purchased, nextExpiryAt: expiry }
}

export function asAccount(raw: unknown): CloudAccount {
  const u = raw as CloudAccount
  const phone = typeof u.phone === 'string' ? u.phone.trim() : ''
  const displayName = typeof u.displayName === 'string' ? u.displayName.trim() : ''
  return {
    id: u.id,
    email: u.email,
    phone: phone || undefined,
    displayName: displayName || undefined,
    plan: u.plan,
    quotaLimit: u.quotaLimit,
    quotaUsed: u.quotaUsed,
    quotaRemaining: u.quotaRemaining,
    quotaPeriodEnd:
      typeof u.quotaPeriodEnd === 'number' ? u.quotaPeriodEnd : undefined,
    planExpiresAt:
      typeof u.planExpiresAt === 'number' ? u.planExpiresAt : null,
    trialEndsAt:
      typeof u.trialEndsAt === 'number' && Number.isFinite(u.trialEndsAt)
        ? u.trialEndsAt
        : null,
    quotaBonus: parseQuotaBonus(u.quotaBonus),
    hasDiagnosticConsent: Boolean(u.hasDiagnosticConsent),
    accountStatus: u.accountStatus === 'disabled' ? 'disabled' : 'active',
    backupSlotLimit:
      typeof u.backupSlotLimit === 'number' ? u.backupSlotLimit : undefined,
    backupSlotLimitOverride:
      u.backupSlotLimitOverride === null ||
      typeof u.backupSlotLimitOverride === 'number'
        ? u.backupSlotLimitOverride
        : undefined,
  }
}

export type CloudHealth = {
  ok: boolean
  paymentProvider: string
  billingAccess?: 'open' | 'closed'
  billingMode?: string
  authMode?: string
  region?: string
}

/** Card checkout is available only when health says `open`. The old `key` token is closed. */
export function billingAccessFromHealth(value: unknown): 'open' | 'closed' {
  return value === 'open' ? 'open' : 'closed'
}

const healthMemo = createReadMemo<CloudHealth>(CLIENT_PLATFORM_READ_CACHE_MS)

/** Public GET /health — source of truth for paymentProvider (Subscribe gate). */
export async function fetchCloudHealth(): Promise<CloudHealth> {
  if (!isCloudBuild()) {
    throw new CloudNotConfiguredError('account')
  }
  const base = getCloudApiBase()
  if (!base) {
    throw new CloudNotConfiguredError(
      'account',
      t('errors.cloud.missingApiBase'),
    )
  }
  return healthMemo.getOrLoad(async () => {
    let res: Response
    try {
      res = await fetch(`${base}/health`)
    } catch {
      throw new CloudApiError(t('errors.cloud.connectFailed'), 0, 'network')
    }
    const data = (await res.json()) as {
      ok?: boolean
      paymentProvider?: string
      billingAccess?: string
      billingMode?: string
      authMode?: string
      region?: string
    }
    if (!res.ok) {
      throw new CloudApiError(t('errors.cloud.connectFailed'), res.status)
    }
    const rawProvider =
      typeof data.paymentProvider === 'string' && data.paymentProvider.trim()
        ? data.paymentProvider.trim()
        : typeof data.billingMode === 'string' && data.billingMode.trim()
          ? data.billingMode.trim()
          : ''
    return {
      ok: data.ok === true,
      paymentProvider: rawProvider,
      billingAccess: billingAccessFromHealth(data.billingAccess),
      billingMode: data.billingMode,
      authMode: data.authMode,
      region: data.region,
    }
  })
}

export type PublicAuthConfig = {
  publicRegister: boolean
  /** False when public signup seats are full (existing accounts can still sign in). */
  registrationOpen: boolean
  maxUsers?: number
  /** False in regions where Sepzok account cloud is not offered. */
  accountCloudAvailable: boolean
  accountCloudMessage?: string
  authMode?: string
  region?: string
  llmModel?: string
  llmAllowedModels?: string[]
  inviteRedeem?: boolean
  loginFactor?: 'invite' | 'invite_sms' | 'sms' | 'email'
  requiresInvite?: boolean
  requiresSms?: boolean
  llmCatalog?: unknown
  cloudRunScaleToZero?: boolean
  lanPair?: boolean
  oauthProviders?: Array<'google' | 'apple'>
  googleClientId?: string
}

const publicAuthMemo = createReadMemo<PublicAuthConfig>(
  CLIENT_PLATFORM_READ_CACHE_MS,
)

export async function fetchPublicAuthConfig(options?: {
  fresh?: boolean
}): Promise<PublicAuthConfig> {
  if (!isCloudBuild()) {
    throw new CloudNotConfiguredError('account')
  }
  const base = getCloudApiBase()
  if (!base) {
    throw new CloudNotConfiguredError(
      'account',
      t('errors.cloud.missingApiBase'),
    )
  }
  if (options?.fresh) publicAuthMemo.clear()
  return publicAuthMemo.getOrLoad(async () => {
    let res: Response
    try {
      res = await fetch(`${base}/v1/auth/public-config`, {
        signal: AbortSignal.timeout(PUBLIC_AUTH_CONFIG_FETCH_MS),
      })
    } catch {
      throw new CloudApiError(t('errors.cloud.connectFailed'), 0, 'network')
    }
    const data = (await res.json()) as {
      publicRegister?: boolean
      registrationOpen?: boolean
      maxUsers?: number
      accountCloudAvailable?: boolean
      accountCloudMessage?: string
      authMode?: string
      region?: string
      llmModel?: string
      llmAllowedModels?: string[]
      inviteRedeem?: boolean
      loginFactor?: string
      requiresInvite?: boolean
      requiresSms?: boolean
      llmCatalog?: unknown
      cloudRunScaleToZero?: boolean
      lanPair?: boolean
      oauthProviders?: unknown
      googleClientId?: unknown
    }
    if (!res.ok) {
      throw new CloudApiError(t('errors.cloud.readRegisterPolicyFailed'), res.status)
    }
    const cloudRunScaleToZero = data.cloudRunScaleToZero === true
    rememberCloudRunScaleToZero(base, cloudRunScaleToZero)
    const accountCloudAvailable = data.accountCloudAvailable !== false
    return {
      publicRegister: data.publicRegister === true && accountCloudAvailable,
      registrationOpen:
        data.registrationOpen === true && accountCloudAvailable,
      maxUsers:
        typeof data.maxUsers === 'number' && Number.isFinite(data.maxUsers)
          ? data.maxUsers
          : undefined,
      accountCloudAvailable,
      accountCloudMessage:
        typeof data.accountCloudMessage === 'string'
          ? data.accountCloudMessage
          : undefined,
      authMode: data.authMode,
      region: data.region,
      llmModel: typeof data.llmModel === 'string' ? data.llmModel : undefined,
      llmAllowedModels: Array.isArray(data.llmAllowedModels)
        ? data.llmAllowedModels.filter((x): x is string => typeof x === 'string')
        : undefined,
      inviteRedeem: data.inviteRedeem === true,
      loginFactor:
        data.loginFactor === 'invite' ||
        data.loginFactor === 'invite_sms' ||
        data.loginFactor === 'sms' ||
        data.loginFactor === 'email'
          ? data.loginFactor
          : undefined,
      oauthProviders:
        data.loginFactor === 'email'
          ? parseOauthProviders(data.oauthProviders)
          : [],
      googleClientId:
        data.loginFactor === 'email' &&
        typeof data.googleClientId === 'string' &&
        data.googleClientId.trim()
          ? data.googleClientId.trim()
          : undefined,
      requiresInvite: data.requiresInvite === true,
      requiresSms: data.requiresSms === true,
      llmCatalog: data.llmCatalog,
      cloudRunScaleToZero,
      lanPair: data.lanPair === true,
    }
  })
}

/** Store a LAN-pair session the same way password login does. */
export async function completeMineLanPairLogin(data: {
  token?: unknown
  refreshToken?: unknown
  refresh_token?: unknown
  user: unknown
}): Promise<CloudAccount> {
  if (!applyReturnedCloudTokens(data)) {
    throw new CloudApiError('登录未返回长期会话', 502, 'no_refresh_token')
  }
  const account = asAccount(data.user)
  saveCachedCloudAccount(account)
  return account
}

export type RefreshSessionResult = 'ok' | 'rejected' | 'unavailable'

const refreshInFlight = new Map<string, Promise<RefreshSessionResult>>()

function refreshFlightKey(backendId?: string): string {
  return backendId || getActiveCloudBackendId() || 'active'
}

function readRefreshTokenFor(backendId?: string): string | null {
  if (!backendId) return getCloudRefreshToken()
  return (
    getBackendSession(backendId)?.refreshToken ||
    (getActiveCloudBackendId() === backendId ? getCloudRefreshToken() : null)
  )
}

function dropRejectedRefresh(backendId: string | undefined): void {
  if (backendId && getActiveCloudBackendId() !== backendId) {
    clearBackendSession(backendId)
    return
  }
  setCloudRefreshToken(null, 'refresh_rejected')
  if (!sessionAccessStillLive(getToken())) {
    setCloudSessionToken(null, 'refresh_rejected')
  }
}

async function refreshSessionOnce(
  base: string,
  backendId?: string,
): Promise<RefreshSessionResult> {
  let refreshToken: string | null
  try {
    refreshToken = readRefreshTokenFor(backendId)
  } catch {
    reportSessionDebug({
      phase: 'refresh',
      code: 'refresh_store_error',
      reason: backendId || 'active',
    })
    return 'unavailable'
  }
  // Missing refresh is not a server rejection — keep the local session so an
  // expired access token (common after an app update / cold start) does not
  // look like a sign-out. Callers still see the original 401.
  if (!refreshToken) {
    reportSessionDebug({
      phase: 'refresh',
      code: 'refresh_no_token',
      reason: backendId || 'active',
    })
    return 'rejected'
  }
  try {
    const res = await fetch(`${base}/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    if (res.status === 401 || res.status === 403) {
      const stored = readRefreshTokenFor(backendId)
      if (stored && stored !== refreshToken) {
        reportSessionDebug({
          phase: 'refresh',
          code: 'refresh_stale',
          status: res.status,
          reason: backendId || 'active',
        })
        return sessionAccessStillLive(getToken()) ? 'ok' : 'rejected'
      }
      dropRejectedRefresh(backendId)
      reportSessionDebug({
        phase: 'refresh',
        code: 'refresh_rejected',
        status: res.status,
        reason: backendId || 'active',
      })
      return 'rejected'
    }
    if (!res.ok) {
      reportSessionDebug({
        phase: 'refresh',
        code: 'refresh_unavailable',
        status: res.status,
        reason: backendId || 'active',
      })
      return 'unavailable'
    }
    const data = (await res.json()) as {
      token?: string
      refreshToken?: string
    }
    if (typeof data.token !== 'string' || !data.token) {
      reportSessionDebug({
        phase: 'refresh',
        code: 'refresh_unavailable',
        reason: 'empty_access',
      })
      return 'unavailable'
    }
    if (backendId && getActiveCloudBackendId() !== backendId) {
      setBackendSession(backendId, {
        token: data.token,
        refreshToken: readReturnedRefreshToken(data),
      })
    } else {
      setCloudSessionToken(data.token, 'refresh')
      const nextRefresh = readReturnedRefreshToken(data)
      if (nextRefresh) setCloudRefreshToken(nextRefresh)
    }
    reportSessionDebug({
      phase: 'refresh',
      reason: 'refresh_ok',
    })
    return 'ok'
  } catch {
    reportSessionDebug({
      phase: 'refresh',
      code: 'refresh_unavailable',
      reason: 'network',
    })
    return 'unavailable'
  }
}

/** Refresh access token. Only drop the session on explicit 401/403 of the current ticket. */
export async function tryRefreshSession(
  base: string,
  backendId?: string,
): Promise<RefreshSessionResult> {
  const key = refreshFlightKey(backendId)
  const existing = refreshInFlight.get(key)
  if (existing) return existing
  const pending = refreshSessionOnce(base, backendId).finally(() => {
    if (refreshInFlight.get(key) === pending) refreshInFlight.delete(key)
  })
  refreshInFlight.set(key, pending)
  return pending
}

type MePayload = {
  user: CloudAccount
  llmCatalog?: unknown
  speech?: unknown
}

// A /me read started before a preference write must not roll back the new catalog.
let catalogRevision = 0
const meMemo = createReadMemo<MePayload>(CLIENT_PLATFORM_READ_CACHE_MS)

subscribeCloudSession(() => meMemo.clear())

/** The same guard covers account cache writes and catalog writes after lazy imports. */
export function accountResponseGuard() {
  const account = cloudAccountGeneration()
  const backend = getActiveCloudBackendId()
  return () => {
    if (account !== cloudAccountGeneration() || backend !== getActiveCloudBackendId() || !getToken()) {
      throw new CloudApiError(t('errors.cloud.loginRequired'), 401, 'unauthorized')
    }
  }
}

export function clearMePayloadMemo(): void {
  meMemo.clear()
}

/** Shared /v1/me load so account + speech catalog do not double-fetch. */
export async function loadMePayload(): Promise<MePayload> {
  if (!getToken()) {
    meMemo.clear()
    throw new CloudApiError(t('errors.cloud.loginRequired'), 401, 'unauthorized')
  }
  const checkAccount = accountResponseGuard()
  const revision = catalogRevision
  const data = await meMemo.getOrLoad(() =>
    businessApi<MePayload>('account', '/v1/me'),
  )
  checkAccount()
  await applyMeLlmCatalog(data.llmCatalog, revision, checkAccount)
  checkAccount()
  return data
}

async function applyMeLlmCatalog(llmCatalog: unknown, revision: number, checkAccount: () => void): Promise<void> {
  try {
    const { getServiceProfile } = await import('../serviceProfile.ts')
    if (getServiceProfile() === 'selfhost') return
    const {
      parseOfficialLlmCatalog,
      applyOfficialCatalogToSettings,
      adoptOfficialAiIfNeeded,
    } = await import('../../llm/officialCatalog.ts')
    const { loadSettings, saveSettings } = await import('../../settings.ts')
    const { isByokUiEnabled } = await import('../byokUi.ts')
    checkAccount()
    if (revision !== catalogRevision) return
    let next = loadSettings()
    const before = JSON.stringify(next)
    const catalog = llmCatalog ? parseOfficialLlmCatalog(llmCatalog) : null
    if (catalog) {
      next = applyOfficialCatalogToSettings(next, catalog)
    }
    next = adoptOfficialAiIfNeeded(next, {
      byokUiEnabled: isByokUiEnabled(),
    })
    if (JSON.stringify(next) !== before) saveSettings(next)
  } catch (error) {
    checkAccount()
    console.warn('Unable to apply the AI catalog', error)
  }
}

export async function fetchMe(): Promise<CloudAccount | null> {
  if (!getToken()) {
    meMemo.clear()
    return null
  }
  const checkAccount = accountResponseGuard()
  const data = await loadMePayload()
  checkAccount()
  const account = asAccount(data.user)
  saveCachedCloudAccount(account)
  return account
}

export async function patchMe(input: {
  displayName: string
}): Promise<CloudAccount> {
  const data = await businessApi<{ user: CloudAccount }>('account', '/v1/me', {
    method: 'PATCH',
    body: JSON.stringify({ displayName: input.displayName }),
  })
  meMemo.clear()
  const account = asAccount(data.user)
  saveCachedCloudAccount(account)
  return account
}

export type LlmPreferencesBody = {
  preferredConfigSetId?: string | null
  customizeEnabled?: boolean
  customBindings?: Record<
    string,
    Record<string, { providerId: string; modelId: string } | null>
  > | null
}

/** Persist official config-set / customize prefs; refreshes local catalog. */
export async function putLlmPreferences(
  body: LlmPreferencesBody,
): Promise<CloudAccount> {
  const checkAccount = accountResponseGuard()
  const data = await businessApi<{
    user: CloudAccount
    llmCatalog?: unknown
  }>('account', '/v1/me/llm-preferences', {
    method: 'PUT',
    body: JSON.stringify(body),
  })
  checkAccount()
  meMemo.clear()
  await applyMeLlmCatalog(data.llmCatalog, ++catalogRevision, checkAccount)
  checkAccount()
  return asAccount(data.user)
}

/** POST /v1/auth/login and store tokens. CN official proxies CloudBase Auth; mine uses Better Auth. */
export async function passwordLoginViaApi(
  email: string,
  password: string,
): Promise<CloudAccount> {
  const username = email.trim()
  const data = await businessApi<{
    token: string
    user: CloudAccount
    refreshToken?: string
  }>('account', '/v1/auth/login', {
    method: 'POST',
    auth: false,
    // CloudBase Auth expects username; mine / selfhosted use email (same value OK).
    body: JSON.stringify({ email: username, username, password }),
  })
  if (!applyReturnedCloudTokens(data)) {
    throw new CloudApiError('登录未返回长期会话', 502, 'no_refresh_token')
  }
  const account = asAccount(data.user)
  saveCachedCloudAccount(account)
  return account
}

export async function phoneLoginViaApi(input: {
  phone: string
  inviteCode?: string
  smsCode?: string
}): Promise<CloudAccount> {
  const data = await businessApi<{
    token: string
    refreshToken?: string
    user: CloudAccount
  }>('account', '/v1/auth/phone/login', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({
      phone: input.phone,
      inviteCode: input.inviteCode,
      smsCode: input.smsCode,
      deviceId: getOrCreateDeviceId(),
      verificationId: getSmsVerificationId() || undefined,
    }),
  })
  if (!applyReturnedCloudTokens(data)) {
    throw new CloudApiError('登录未返回长期会话', 502, 'no_refresh_token')
  }
  setSmsVerificationId(null)
  const account = asAccount(data.user)
  saveCachedCloudAccount(account)
  return account
}

export async function sendPhoneCodeViaApi(phone: string): Promise<void> {
  const data = await businessApi<{ ok?: boolean; verificationId?: string }>(
    'account',
    '/v1/auth/phone/send-code',
    {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ phone, deviceId: getOrCreateDeviceId() }),
    },
  )
  setSmsVerificationId(data.verificationId || null)
}

export async function logoutViaApi(): Promise<void> {
  try {
    await businessApi('account', '/v1/auth/logout', { method: 'POST' })
  } catch {
    /* clear local anyway */
  }
  setCloudSessionToken(null, 'logout')
  setCloudRefreshToken(null, 'logout')
  await clearSharedDevSession()
}
