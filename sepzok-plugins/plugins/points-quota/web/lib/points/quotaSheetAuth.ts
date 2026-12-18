/**
 * Quota top-up sheet session view. Prefs may still hold an access token after
 * the cloud rejected it (no refresh / refresh failed). The sheet must not treat
 * "token present" as a live session for offers / ads calls.
 */
export type QuotaSheetAuth = 'guest' | 'live' | 'expired'

export function resolveQuotaSheetAuth(input: {
  hasToken: boolean
  /** Successful /v1/me projection for this open; null when getMe returned null or was skipped. */
  me: unknown | null
}): QuotaSheetAuth {
  if (!input.hasToken) return 'guest'
  if (input.me != null) return 'live'
  return 'expired'
}

/** Unauthorized from offers/status after a live me (or memo) must still force re-login. */
export function isQuotaSheetUnauthorized(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const status = (err as { status?: unknown }).status
  const code = (err as { code?: unknown }).code
  return status === 401 || code === 'unauthorized'
}
