/**
 * Shared commercial runtime helpers (no provider-specific auth).
 */
import {
  loadCloudUiPrefs as loadPrefs,
  migrateCloudUiPrefsForLoginOwnership,
  saveCloudUiPrefs,
  setStoredDiagnosticConsentToken,
  setStoredSessionDetailsConsentToken,
} from './prefs.ts'
import {
  getServiceProfile,
  hasLegalAccepted,
  resolveServiceApiBase,
  setLegalAccepted,
} from './serviceProfile.ts'
import { t } from '../i18n/runtime.ts'
import { getCloudRegion } from './cloudRegion.ts'
import type { CloudFeature, CloudUiPrefs, UserMode } from './types.ts'

export { getCloudRegion }

export class CloudNotConfiguredError extends Error {
  readonly feature: CloudFeature | string
  readonly code?: string

  constructor(feature: CloudFeature | string, detail?: string, code?: string) {
    super(
      detail ||
        t('errors.cloud.notConfigured', { feature }),
    )
    this.name = 'CloudNotConfiguredError'
    this.feature = feature
    this.code = code
  }
}

export class CloudApiError extends Error {
  readonly status?: number
  readonly code?: string

  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.name = 'CloudApiError'
    this.status = status
    this.code = code
  }
}

export function isSmsRateLimitMessage(s: string): boolean {
  return /1 text message per minute|receive up to \d+ text|验证码发送太频繁/i.test(
    String(s || ''),
  )
}

export function isSmsSendRateLimited(err: unknown): boolean {
  if (typeof err === 'string') return isSmsRateLimitMessage(err)
  if (!err || typeof err !== 'object') return false
  const o = err as CloudApiError
  if (o.code === 'sms_rate_limited') return true
  return isSmsRateLimitMessage(String(o.message || ''))
}

function localizeKnownCloudMessage(s: string): string {
  const n = s.trim().replace(/[.。]+$/, '').toLowerCase()
  if (isSmsRateLimitMessage(s) || n === 'sms_rate_limited') {
    return t('errors.cloud.smsRateLimited')
  }
  if (n === 'username or password incorrect') {
    return t('errors.cloud.badCredentials')
  }
  if (/user backup must not include cloud session tokens/i.test(s)) {
    return t('settings.cloud.backup.sessionTokens')
  }
  if (
    /nosql_quota_exceeded|outofreadrequestquota|outofwriterequestquota|exceed_request_limit|read overrun|write overrun|文档数据库配额已用尽/i.test(
      s,
    )
  ) {
    return t('errors.cloud.nosqlQuotaExceeded')
  }
  return s
}

/** Turn SDK / unknown throw values into a user-visible string (never "[object Object]"). */
export function formatUnknownError(
  err: unknown,
  fallback = '未知错误',
): string {
  if (err instanceof CloudApiError && err.code === 'sms_rate_limited') {
    return t('errors.cloud.smsRateLimited')
  }
  if (err instanceof CloudApiError && err.code === 'users_full') {
    return t('errors.cloud.usersFull')
  }
  if (err instanceof CloudApiError && err.code === 'registration_closed') {
    return t('errors.cloud.registrationClosed')
  }
  if (
    err instanceof CloudApiError &&
    err.code === 'registration_capacity_unavailable'
  ) {
    return t('errors.cloud.registrationCapacityUnavailable')
  }
  if (err instanceof CloudApiError && err.code === 'email_already_registered') {
    return t('errors.cloud.emailAlreadyRegistered')
  }
  if (err instanceof CloudApiError && err.code === 'oauth_cancelled') {
    return t('errors.cloud.oauthCancelled')
  }
  if (err instanceof CloudApiError && err.code === 'oauth_unavailable') {
    return t('errors.cloud.oauthUnavailable')
  }
  const raw = formatUnknownErrorRaw(err, fallback)
  return localizeKnownCloudMessage(raw)
}

function formatUnknownErrorRaw(
  err: unknown,
  fallback: string,
): string {
  if (err == null) return fallback
  if (typeof err === 'string') {
    const s = err.trim()
    return s && s !== '[object Object]' ? s : fallback
  }
  if (err instanceof Error) {
    const m = String(err.message || '').trim()
    if (m && m !== '[object Object]') return m
  }
  if (typeof err === 'object') {
    const o = err as Record<string, unknown>
    for (const key of ['message', 'error_description', 'msg', 'error', 'code']) {
      const v = o[key]
      if (typeof v === 'string') {
        const s = v.trim()
        if (s && s !== '[object Object]') {
          if (key === 'code' && typeof o.message === 'object') {
            const nested = formatUnknownError(o.message, '')
            if (nested) return `${s}: ${nested}`
          }
          return s
        }
      } else if (v && typeof v === 'object') {
        const nested = formatUnknownError(v, '')
        if (nested) return nested
      }
    }
    try {
      const json = JSON.stringify(err)
      if (json && json !== '{}' && json !== 'null') {
        return json.length > 280 ? `${json.slice(0, 280)}…` : json
      }
    } catch {
      /* ignore */
    }
  }
  const s = String(err)
  return s && s !== '[object Object]' ? s : fallback
}

/**
 * Official intl builds still bake `cloudProvider: "supabase"`, but that means
 * the Supabase-*shaped* client against the Aliyun Singapore cell (self-hosted
 * GoTrue at api.en.sepzok.com) — not the retired hosted Supabase SaaS project.
 * CN remains `cloudbase`. Do not open the Supabase dashboard for intl auth mail.
 */
export function getCloudProvider(): 'cloudbase' | 'supabase' | 'selfhosted' {
  if (getServiceProfile() === 'selfhost') return 'selfhosted'
  const explicit = (
    import.meta.env.VITE_CLOUD_PROVIDER as string | undefined
  )?.trim()
  if (explicit === 'selfhosted' || explicit === 'cloudbase' || explicit === 'supabase') {
    return explicit
  }
  throw new Error('VITE_CLOUD_PROVIDER 未设置，必须是 cloudbase、supabase 或 selfhosted')
}

export function isCloudBuild(): boolean {
  return true
}

/** Baked official API base (ignores profile). Never appends `/pocket-api`. */
export function getBakedCloudApiBase(): string | null {
  const base = (import.meta.env.VITE_CLOUD_API_BASE as string | undefined)?.trim()
  if (!base) return null
  return base.replace(/\/$/, '')
}

/** Active profile API base — never falls back across profiles. */
export function getCloudApiBase(): string | null {
  return resolveServiceApiBase()
}

export function loadCloudUiPrefs(): CloudUiPrefs {
  return migrateCloudUiPrefsForLoginOwnership()
}

export function setCloudEnabled(enabled: boolean): void {
  if (enabled && getServiceProfile() === 'offline') {
    throw new CloudNotConfiguredError(
      'account',
      t('errors.cloud.onlineDisabled', { feature: 'account' }),
    )
  }
  if (enabled && !getCloudApiBase()) {
    throw new CloudNotConfiguredError(
      'account',
      t('errors.cloud.missingApiBaseEnable'),
    )
  }
  const prev = loadPrefs()
  saveCloudUiPrefs({
    enabled: enabled === true,
    privacyAccepted: prev.privacyAccepted === true,
    userMode: prev.userMode === 'geek' ? 'geek' : 'standard',
  })
  if (!enabled) {
    setStoredDiagnosticConsentToken(null)
    setStoredSessionDetailsConsentToken(null)
  }
}

export function isCloudEnabled(): boolean {
  if (getServiceProfile() === 'offline') return false
  return loadCloudUiPrefs().enabled === true && Boolean(getCloudApiBase())
}

export function getUserMode(): UserMode {
  return loadCloudUiPrefs().userMode === 'geek' ? 'geek' : 'standard'
}

export function setUserMode(mode: UserMode): void {
  const prev = loadCloudUiPrefs()
  saveCloudUiPrefs({
    enabled: prev.enabled === true,
    privacyAccepted: prev.privacyAccepted === true,
    userMode: mode === 'geek' ? 'geek' : 'standard',
  })
}

export function hasPrivacyAccepted(): boolean {
  return hasLegalAccepted()
}

/** Signed-in online path whose stored legal version is stale. */
export function needsLegalReconsent(): boolean {
  if (!isCloudBuild()) return false
  if (getServiceProfile() !== 'official') return false
  if (!loadCloudUiPrefs().enabled) return false
  return !hasLegalAccepted()
}

export function setPrivacyAccepted(accepted: boolean): void {
  setLegalAccepted(accepted === true)
}

/** Official-only: never available on 我的服务 / selfhost backends.
 *  Cloud-cap live library (`sync`) + process control plane are shared with mine. */
const OFFICIAL_ONLY_FEATURES = new Set<string>([
  'llm_proxy',
  'app_backup',
  'diagnostic_intake',
  'web_search',
  'speech',
])

export function skipsOfficialLegal(
  feature: CloudFeature | string,
  backendId?: string,
): boolean {
  if (typeof backendId === 'string' && backendId.startsWith('cloud-selfhost:')) {
    return true
  }
  return (
    getServiceProfile() === 'selfhost' &&
    !OFFICIAL_ONLY_FEATURES.has(String(feature))
  )
}

export function requireCloud(feature: CloudFeature | string): void {
  if (!isCloudBuild()) {
    throw new CloudNotConfiguredError(feature)
  }
  if (getServiceProfile() === 'offline') {
    throw new CloudNotConfiguredError(
      feature,
      t('errors.cloud.onlineDisabled', { feature }),
    )
  }
  if (
    OFFICIAL_ONLY_FEATURES.has(String(feature)) &&
    getServiceProfile() !== 'official'
  ) {
    throw new CloudNotConfiguredError(
      feature,
      t('errors.cloud.onlineDisabled', { feature }),
    )
  }
  if (!getCloudApiBase()) {
    throw new CloudNotConfiguredError(
      feature,
      t('errors.cloud.missingApiBase'),
    )
  }
  if (!loadCloudUiPrefs().enabled) {
    throw new CloudNotConfiguredError(
      feature,
      t('errors.cloud.onlineDisabled', { feature }),
    )
  }
  if (!skipsOfficialLegal(feature) && !hasLegalAccepted()) {
    throw new CloudNotConfiguredError(
      feature,
      t('errors.cloud.legalReconsentRequired'),
      'legal_reconsent_required',
    )
  }
}

/**
 * A function bound to backendId uses that backend's session and URL.
 * Do not require the active profile to be signed in or to have an API base.
 */
export function requireRoutedCloud(
  feature: CloudFeature | string,
  backendId?: string,
): void {
  if (!isCloudBuild()) {
    throw new CloudNotConfiguredError(feature)
  }
  if (getServiceProfile() === 'offline') {
    throw new CloudNotConfiguredError(
      feature,
      t('errors.cloud.onlineDisabled', { feature }),
    )
  }
  if (OFFICIAL_ONLY_FEATURES.has(String(feature))) {
    if (
      getServiceProfile() !== 'official' ||
      (typeof backendId === 'string' && backendId.startsWith('cloud-selfhost:'))
    ) {
      throw new CloudNotConfiguredError(
        feature,
        t('errors.cloud.onlineDisabled', { feature }),
      )
    }
  }
  if (!skipsOfficialLegal(feature, backendId) && !hasLegalAccepted()) {
    throw new CloudNotConfiguredError(
      feature,
      t('errors.cloud.legalReconsentRequired'),
      'legal_reconsent_required',
    )
  }
}

export function assertNoDefaultCloudDiagnosticUrl(url: string): void {
  const trimmed = url.trim().toLowerCase()
  if (!trimmed) return
  if (
    /(?:^|\.)pocket\.(?:app|dev|io|cloud)(?:\/|:|$)/i.test(trimmed) ||
    /pocket-diagnostics\./i.test(trimmed)
  ) {
    throw new CloudNotConfiguredError(
      'diagnostic_intake',
      t('errors.cloud.diagnosticWebhookReserved'),
    )
  }
}

export function supportsSelfRegister(): boolean {
  const provider = getCloudProvider()
  return provider === 'selfhosted' || provider === 'supabase'
}

export function supportsInviteAccept(): boolean {
  return getCloudProvider() === 'selfhosted'
}

/** Redeem one-time invite codes (邀请测试期). Supabase: not supported. */
export function supportsInviteRedeem(): boolean {
  const p = getCloudProvider()
  return p === 'cloudbase' || p === 'selfhosted'
}
