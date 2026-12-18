import { t } from '../i18n/runtime.ts'
import { CloudApiError } from './commercial-core.ts'
import {
  getCloudSessionToken,
  getLastSessionEnd,
  sessionEndUserMessage,
  setCloudRefreshToken,
  setCloudSessionToken,
} from './prefs.ts'
import type { RefreshSessionResult } from './providers/api-client.ts'

/** Sepzok login session rejected by the cloud — not a BYOK API Key failure. */
export function isCloudSessionUnauthorizedBody(body: string): boolean {
  const raw = String(body || '')
  if (!raw.trim()) return false
  return (
    /会话无效或已过期|需要登录/.test(raw) ||
    /sign-in expired|session (?:is )?(?:invalid|expired)|please sign in/i.test(
      raw,
    )
  )
}

export function cloudSessionExpiredError(): CloudApiError {
  const ended = getLastSessionEnd()
  const detail = sessionEndUserMessage(ended?.reason, t)
  return new CloudApiError(
    detail || t('errors.cloud.sessionExpired'),
    401,
    'unauthorized',
  )
}

export function cloudSessionNetworkError(): CloudApiError {
  return new CloudApiError(
    t('errors.cloud.connectFailedWithLocalOk'),
    0,
    'network',
  )
}

export type RecoverCloudSessionAction = 'retry' | 'login' | 'network'

export async function recoverCloudSessionAfterUnauthorized(
  base: string,
  opts?: {
    backendId?: string
    refresh?: (
      apiBase: string,
      backendId?: string,
    ) => Promise<RefreshSessionResult>
    readAccessToken?: () => string | null
  },
): Promise<{ action: RecoverCloudSessionAction; token?: string }> {
  const refresh =
    opts?.refresh ||
    (await import('./providers/api-client.ts')).tryRefreshSession
  const readToken = opts?.readAccessToken || getCloudSessionToken
  const result = await refresh(base, opts?.backendId)
  if (result === 'ok') {
    const token = readToken()
    if (token) return { action: 'retry', token }
    return { action: 'login' }
  }
  if (result === 'unavailable') return { action: 'network' }
  return { action: 'login' }
}

/** One refresh + one retry. All host Sepzok-session fetches go through here. */
export async function fetchCloudWithSessionRetry(input: {
  url: string
  init?: RequestInit
  accessToken: string
  base: string
  backendId?: string
  readAccessToken?: () => string | null
  fetchImpl?: typeof fetch
  recover?: typeof recoverCloudSessionAfterUnauthorized
}): Promise<Response> {
  const fetchImpl = input.fetchImpl || fetch
  const recover = input.recover || recoverCloudSessionAfterUnauthorized
  const withAuth = (accessToken: string): RequestInit => {
    const headers = new Headers(input.init?.headers)
    headers.set('Authorization', `Bearer ${accessToken}`)
    return { ...input.init, headers }
  }
  let res = await fetchImpl(input.url, withAuth(input.accessToken))
  if (res.status !== 401) return res
  const recovered = await recover(input.base, {
    backendId: input.backendId,
    readAccessToken: input.readAccessToken,
  })
  if (recovered.action === 'retry' && recovered.token) {
    res = await fetchImpl(input.url, withAuth(recovered.token))
    if (res.status === 401) {
      const readToken = input.readAccessToken || getCloudSessionToken
      let used = recovered.token
      let stored = readToken()
      if (stored && stored !== used) {
        res = await fetchImpl(input.url, withAuth(stored))
        if (res.status !== 401) return res
        used = stored
        stored = readToken()
      }
      if (stored && stored !== used) throw cloudSessionExpiredError()
      setCloudRefreshToken(null, 'retry_unauthorized')
      setCloudSessionToken(null, 'retry_unauthorized')
      throw cloudSessionExpiredError()
    }
    return res
  }
  if (recovered.action === 'network') throw cloudSessionNetworkError()
  throw cloudSessionExpiredError()
}
