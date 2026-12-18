/** JWT exp / sub helpers. Do not return token strings. */

function decodeJwtPayload(
  token: string,
): { exp?: unknown; sub?: unknown; uid?: unknown } | null {
  const parts = token.split('.')
  if (parts.length < 2) return null
  try {
    const raw = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const pad = raw + '='.repeat((4 - (raw.length % 4)) % 4)
    if (typeof atob !== 'function') return null
    return JSON.parse(atob(pad)) as {
      exp?: unknown
      sub?: unknown
      uid?: unknown
    }
  } catch {
    return null
  }
}

/** JWT sub/uid; empty if missing. Never returns the token. */
export function sessionTokenSub(token: string | null | undefined): string {
  const payload = decodeJwtPayload(String(token || ''))
  if (!payload) return ''
  for (const value of [payload.sub, payload.uid]) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

/** Both tokens name a user and they are not the same account. */
export function sessionTokensDifferentUser(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  const a = sessionTokenSub(left)
  const b = sessionTokenSub(right)
  return Boolean(a && b && a !== b)
}

export function readTokenExpiry(
  token: string | null,
  nowSec = Math.floor(Date.now() / 1000),
): { hasToken: boolean; tokenExpired: boolean } {
  if (!token) return { hasToken: false, tokenExpired: false }
  const payload = decodeJwtPayload(token)
  if (payload == null || typeof payload.exp !== 'number') {
    return { hasToken: true, tokenExpired: false }
  }
  return { hasToken: true, tokenExpired: payload.exp < nowSec }
}

/** True only when exp is a number still in the future. Missing exp is not live. */
export function accessJwtStillLive(
  token: string | null,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  if (!token) return false
  const payload = decodeJwtPayload(token)
  return typeof payload?.exp === 'number' && payload.exp > nowSec
}

/**
 * JWT still live, and optional local test max-age has not elapsed.
 * `testMaxAgeSec <= 0` means production (ignore issued-at).
 * Test mode with no issued-at stamp treats the access as expired so refresh runs.
 */
export function accessSessionStillLive(
  token: string | null,
  nowSec = Math.floor(Date.now() / 1000),
  opts?: { issuedAtMs?: number | null; testMaxAgeSec?: number },
): boolean {
  if (!accessJwtStillLive(token, nowSec)) return false
  const maxAge = opts?.testMaxAgeSec ?? 0
  if (maxAge <= 0) return true
  const issuedAtMs = opts?.issuedAtMs
  if (typeof issuedAtMs !== 'number' || !Number.isFinite(issuedAtMs)) return false
  return nowSec * 1000 - issuedAtMs < maxAge * 1000
}
