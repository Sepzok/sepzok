import { officialNetworkAllowed } from '../cloud/officialNetwork.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
/**
 * Built-in (APK-baked) official diagnostic feedback destination.
 * URL is fixed at build time; sending requires an explicit local opt-in (default off).
 */

const ENABLED_KEY = 'sepzok.diagnostics.officialFeedbackEnabled'

function envOf(key: string): string {
  try {
    const env = (import.meta as ImportMeta & { env?: Record<string, unknown> }).env
    const v = env?.[key]
    return typeof v === 'string' ? v.trim() : ''
  } catch {
    return ''
  }
}

/** Pure resolver (testable without mocking import.meta.env). */
export function resolveBuiltInFeedbackUrl(opts: {
  feedbackUrl?: string
  apiBase?: string
}): string | null {
  const explicit = (opts.feedbackUrl || '').trim()
  if (explicit) return explicit.replace(/\/$/, '')
  const base = (opts.apiBase || '').trim()
  if (!base) return null
  return `${base.replace(/\/$/, '')}/v1/diagnostics/intake`
}

/** Hardcoded official feedback URL from build, or null when not baked in. */
export function getBuiltInFeedbackUrl(): string | null {
  if (!officialNetworkAllowed()) return null
  return resolveBuiltInFeedbackUrl({
    feedbackUrl: envOf('VITE_DIAGNOSTICS_FEEDBACK_URL'),
    apiBase: envOf('VITE_CLOUD_API_BASE'),
  })
}

export function hasBuiltInFeedbackUrl(): boolean {
  return Boolean(getBuiltInFeedbackUrl())
}

/** Explicit user opt-in; default false (never auto-on). */
export function isOfficialFeedbackEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    return hostStorageGet(ENABLED_KEY) === '1'
  } catch {
    return false
  }
}

export function setOfficialFeedbackEnabled(enabled: boolean): void {
  if (typeof localStorage === 'undefined') {
    throw new Error('localStorage unavailable')
  }
  if (enabled) {
    hostStorageSet(ENABLED_KEY, '1')
  } else {
    hostStorageRemove(ENABLED_KEY)
  }
}

export function clearOfficialFeedbackEnabled(): void {
  try {
    if (typeof localStorage === 'undefined') return
    hostStorageRemove(ENABLED_KEY)
  } catch {
    /* ignore */
  }
}

/** Ready to use official send path (URL baked + opt-in on). Consent/login checked separately. */
export function isOfficialFeedbackReady(): boolean {
  return hasBuiltInFeedbackUrl() && isOfficialFeedbackEnabled()
}
