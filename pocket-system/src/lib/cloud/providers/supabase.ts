/**
 * Intl official auth client: `@supabase/supabase-js` talks to the Singapore
 * cell GoTrue (`VITE_CLOUD_SUPABASE_URL` → api.en.sepzok.com), not hosted
 * Supabase (*.supabase.co). Email OTP templates live on that cell
 * (GOTRUE_MAILER_TEMPLATES_* → compose templates-server), not a SaaS console.
 */
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { CloudAccount } from '../types.ts'
import { t } from '../../i18n/runtime.ts'
import { isNativeShell } from '../../a2hs.ts'
import { setCloudRefreshToken, setCloudSessionToken } from '../prefs.ts'
import { CloudApiError } from '../commercial-core.ts'
import {
  nativeOauthShell,
  startAndroidGoogle,
  startNativeApple,
  startSystemBrowser,
} from '../oauthBridge.ts'
import {
  NATIVE_OAUTH_REDIRECT,
  OAUTH_AGE_STORAGE_KEY,
  oauthTransport,
} from '../oauthTransport.ts'
import {
  businessApi,
  fetchCloudHealth,
  fetchMe,
  fetchPublicAuthConfig,
  logoutViaApi,
} from './api-client.ts'

function supabaseClient() {
  const url = (import.meta.env.VITE_CLOUD_SUPABASE_URL as string | undefined)?.trim()
  const anonKey = (
    import.meta.env.VITE_CLOUD_SUPABASE_ANON_KEY as string | undefined
  )?.trim()
  if (!url || !anonKey) {
    throw new CloudApiError(
      t('errors.cloud.missingSupabaseEnv'),
      0,
      'config',
    )
  }
  return createClient(url, anonKey, {
    auth: {
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  })
}

export async function cloudLogin(
  email: string,
  password: string,
): Promise<CloudAccount> {
  const sb = supabaseClient()
  const { data, error } = await sb.auth.signInWithPassword({ email, password })
  if (error || !data.session?.access_token) {
    throw new CloudApiError(error?.message || t('errors.cloud.loginFailed'), 401, 'login_failed')
  }
  setCloudSessionToken(data.session.access_token)
  if (data.session.refresh_token) {
    setCloudRefreshToken(data.session.refresh_token)
  }
  return fetchMe()
}

export async function cloudLogout(): Promise<void> {
  try {
    const sb = supabaseClient()
    await sb.auth.signOut()
  } catch {
    /* ignore */
  }
  await logoutViaApi()
}

export async function cloudGetHealth() {
  return fetchCloudHealth()
}

export async function cloudGetPublicAuthConfig(options?: { fresh?: boolean }) {
  return fetchPublicAuthConfig(options)
}

export async function cloudGetMe(): Promise<CloudAccount | null> {
  return fetchMe()
}

export async function cloudAcceptInvite(): Promise<CloudAccount> {
  throw new CloudApiError(
    t('errors.cloud.inviteUseSupabaseDashboard'),
    400,
    'invite_disabled',
  )
}

export async function registerWithSignUp(
  signUp: (
    email: string,
    password: string,
  ) => Promise<{
    error: { message: string } | null
    session: { access_token?: string; refresh_token?: string } | null
  }>,
  email: string,
  password: string,
  loadMe: () => Promise<CloudAccount>,
): Promise<CloudAccount> {
  const { error, session } = await signUp(email, password)
  const token = session?.access_token
  if (error || !token) {
    throw new CloudApiError(
      error?.message || t('errors.cloud.registerDisabledGlobal'),
      403,
      'register_failed',
    )
  }
  setCloudSessionToken(token)
  if (session.refresh_token) setCloudRefreshToken(session.refresh_token)
  return loadMe()
}

export async function cloudRegister(
  email: string,
  password: string,
): Promise<CloudAccount> {
  const sb = supabaseClient()
  const trimmed = email.trim()
  return registerWithSignUp(
    async (nextEmail, nextPassword) => {
      const { data, error } = await sb.auth.signUp({
        email: nextEmail,
        password: nextPassword,
        options: { data: { age16: true } },
      })
      return { error, session: data.session }
    },
    trimmed,
    password,
    () => fetchMe(),
  )
}

export function isReviewAddress(email: string) {
  return /^[a-z0-9][a-z0-9_-]{0,62}@review\.sepzok\.com$/i.test(email.trim())
}

/**
 * Send an email OTP via cell GoTrue `signInWithOtp`.
 * Templates with `{{ .Token }}` are on the Aliyun cell (not Supabase SaaS).
 */
export async function cloudSendEmailCode(
  email: string,
  options?: { allowCreate?: boolean },
): Promise<void> {
  if (isReviewAddress(email)) return
  const sb = supabaseClient()
  const { error } = await sb.auth.signInWithOtp({
    email: email.trim(),
    options: {
      shouldCreateUser: options?.allowCreate === true,
    },
  })
  if (error) {
    throw new CloudApiError(
      error.message || t('errors.cloud.smsSendFailed'),
      400,
      'email_send_failed',
    )
  }
}

export async function cloudLoginWithEmailOtp(input: {
  email: string
  code: string
}): Promise<CloudAccount> {
  if (isReviewAddress(input.email)) {
    const session = await businessApi<{ access_token: string; refresh_token: string }>(
      'account', '/v1/auth/review-email', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ email: input.email.trim(), code: input.code.trim() }),
      },
    )
    if (!session.access_token || !session.refresh_token) {
      throw new CloudApiError(t('errors.cloud.loginFailed'), 401, 'login_failed')
    }
    storeSession(session)
    return fetchMe()
  }
  const sb = supabaseClient()
  const { data, error } = await sb.auth.verifyOtp({
    email: input.email.trim(),
    token: input.code.trim(),
    type: 'email',
  })
  if (error || !data.session?.access_token) {
    throw new CloudApiError(
      error?.message || t('errors.cloud.loginFailed'),
      401,
      'login_failed',
    )
  }
  storeSession(data.session)
  return fetchMe()
}

export async function cloudRegisterWithEmailOtp(input: {
  email: string
  password: string
  code: string
  attestAge16: boolean
}): Promise<CloudAccount> {
  if (isReviewAddress(input.email)) {
    throw new CloudApiError(t('errors.cloud.loginFailed'), 403, 'login_failed')
  }
  const sb = supabaseClient()
  const { data, error } = await sb.auth.verifyOtp({
    email: input.email.trim(),
    token: input.code.trim(),
    type: 'email',
  })
  if (error || !data.session?.access_token) {
    throw new CloudApiError(
      error?.message || t('errors.cloud.registerDisabledGlobal'),
      403,
      'register_failed',
    )
  }
  storeSession(data.session)
  try {
    const updated = await sb.auth.updateUser({
      password: input.password,
      ...(input.attestAge16 ? { data: { age16: true } } : {}),
    })
    if (updated.error) {
      throw new CloudApiError(updated.error.message, 401, 'register_failed')
    }
    const next = (await sb.auth.getSession()).data.session
    if (next) storeSession(next)
    return await fetchMe()
  } catch (err) {
    await clearSupabaseSession(sb)
    throw err instanceof CloudApiError
      ? err
      : new CloudApiError(
          err instanceof Error ? err.message : t('errors.cloud.registerDisabledGlobal'),
          403,
          'register_failed',
        )
  }
}

/**
 * Send a password-recovery email OTP via cell GoTrue.
 * Uses recovery mailer template (`{{ .Token }}`), not signInWithOtp / login OTP.
 */
export async function cloudSendEmailResetCode(email: string): Promise<void> {
  if (isReviewAddress(email)) {
    throw new CloudApiError(t('errors.cloud.loginFailed'), 403, 'login_failed')
  }
  const sb = supabaseClient()
  const { error } = await sb.auth.resetPasswordForEmail(email.trim())
  if (error) {
    throw new CloudApiError(
      error.message || t('errors.cloud.smsSendFailed'),
      400,
      'email_send_failed',
    )
  }
}

/**
 * Verify recovery OTP then set a new password. Leaves the user signed in.
 */
export async function cloudResetPasswordWithEmailOtp(input: {
  email: string
  code: string
  password: string
}): Promise<CloudAccount> {
  if (isReviewAddress(input.email)) {
    throw new CloudApiError(t('errors.cloud.loginFailed'), 403, 'login_failed')
  }
  const sb = supabaseClient()
  const { data, error } = await sb.auth.verifyOtp({
    email: input.email.trim(),
    token: input.code.trim(),
    type: 'recovery',
  })
  if (error || !data.session?.access_token) {
    throw new CloudApiError(
      error?.message || t('errors.cloud.loginFailed'),
      401,
      'reset_failed',
    )
  }
  storeSession(data.session)
  try {
    const updated = await sb.auth.updateUser({ password: input.password })
    if (updated.error) {
      throw new CloudApiError(updated.error.message, 400, 'reset_failed')
    }
    const next = (await sb.auth.getSession()).data.session
    if (next) storeSession(next)
    return await fetchMe()
  } catch (err) {
    await clearSupabaseSession(sb)
    throw err instanceof CloudApiError
      ? err
      : new CloudApiError(
          err instanceof Error ? err.message : t('errors.cloud.loginFailed'),
          400,
          'reset_failed',
        )
  }
}

function storeSession(session: { access_token?: string; refresh_token?: string }) {
  if (!session.access_token) return
  setCloudSessionToken(session.access_token)
  if (session.refresh_token) setCloudRefreshToken(session.refresh_token)
}

function oauthError(err: unknown, fallback: string): CloudApiError {
  if (err instanceof CloudApiError) return err
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : 'oauth_unavailable'
  if (code === 'cancelled' || code === 'oauth_cancelled') {
    return new CloudApiError(t('errors.cloud.oauthCancelled'), 400, 'oauth_cancelled')
  }
  if (code === 'oauth_unavailable' || code === 'unavailable') {
    return new CloudApiError(t('errors.cloud.oauthUnavailable'), 400, 'oauth_unavailable')
  }
  const message = err instanceof Error && err.message ? err.message : fallback
  return new CloudApiError(message, 401, code)
}

async function clearSupabaseSession(sb: SupabaseClient) {
  try {
    await sb.auth.signOut()
  } catch {
    /* the local tokens still have to go */
  }
  setCloudSessionToken(null)
  setCloudRefreshToken(null)
}

async function finishSupabaseSession(
  sb: SupabaseClient,
  session: Session,
  attestAge16: boolean,
): Promise<CloudAccount> {
  storeSession(session)
  try {
    if (attestAge16) {
      const updated = await sb.auth.updateUser({ data: { age16: true } })
      if (updated.error) {
        throw new CloudApiError(updated.error.message, 401, 'age_required')
      }
      const next = (await sb.auth.getSession()).data.session
      if (next) storeSession(next)
    }
    return await fetchMe()
  } catch (err) {
    await clearSupabaseSession(sb)
    throw err instanceof CloudApiError
      ? err
      : oauthError(err, t('errors.cloud.loginFailed'))
  }
}

function stripOAuthParams() {
  const url = new URL(window.location.href)
  url.hash = ''
  url.searchParams.delete('code')
  url.searchParams.delete('error')
  url.searchParams.delete('error_description')
  const next = `${url.pathname}${url.search}`
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (next !== current) history.replaceState(window.history.state, '', next)
}

function webRedirectTo(): string {
  const url = new URL(window.location.href)
  url.hash = ''
  url.searchParams.delete('code')
  url.searchParams.delete('error')
  url.searchParams.delete('error_description')
  return url.toString()
}

function rememberAgeChoice(attestAge16: boolean) {
  try {
    sessionStorage.setItem(OAUTH_AGE_STORAGE_KEY, attestAge16 ? '1' : '0')
  } catch {
    /* private mode still continues; the server rejects a new account without age */
  }
}

function takeAgeChoice(): boolean {
  try {
    const value = sessionStorage.getItem(OAUTH_AGE_STORAGE_KEY) === '1'
    sessionStorage.removeItem(OAUTH_AGE_STORAGE_KEY)
    return value
  } catch {
    return false
  }
}

async function startWebGoogle(attestAge16: boolean): Promise<CloudAccount> {
  if (isNativeShell()) {
    throw new CloudApiError(t('errors.cloud.oauthUnavailable'), 400, 'oauth_unavailable')
  }
  rememberAgeChoice(attestAge16)
  const sb = supabaseClient()
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: webRedirectTo() },
  })
  if (error) throw oauthError(error, t('errors.cloud.loginFailed'))
  return new Promise(() => {})
}

export async function cloudLoginWithGoogle(input: {
  clientId: string
  attestAge16: boolean
}): Promise<CloudAccount> {
  const transport = oauthTransport(nativeOauthShell(), 'google')
  if (transport === 'id-token') {
    try {
      const idToken = await startAndroidGoogle(input.clientId)
      const sb = supabaseClient()
      const { data, error } = await sb.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
      })
      if (error || !data.session) throw oauthError(error, t('errors.cloud.loginFailed'))
      return finishSupabaseSession(sb, data.session, input.attestAge16)
    } catch (err) {
      throw oauthError(err, t('errors.cloud.loginFailed'))
    }
  }
  if (transport === 'system-browser') {
    try {
      const sb = supabaseClient()
      const { data, error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          skipBrowserRedirect: true,
          redirectTo: NATIVE_OAUTH_REDIRECT,
        },
      })
      if (error || !data?.url) throw oauthError(error, t('errors.cloud.loginFailed'))
      const callback = await startSystemBrowser(data.url)
      const code = new URL(callback).searchParams.get('code')
      if (!code) {
        const reason = new URL(callback).searchParams.get('error') || 'cancelled'
        throw Object.assign(new Error(reason), { code: reason === 'access_denied' ? 'cancelled' : reason })
      }
      const exchanged = await sb.auth.exchangeCodeForSession(code)
      if (exchanged.error || !exchanged.data.session) {
        throw oauthError(exchanged.error, t('errors.cloud.loginFailed'))
      }
      return finishSupabaseSession(sb, exchanged.data.session, input.attestAge16)
    } catch (err) {
      throw oauthError(err, t('errors.cloud.loginFailed'))
    }
  }
  return startWebGoogle(input.attestAge16)
}

export async function cloudLoginWithApple(input: {
  attestAge16: boolean
}): Promise<CloudAccount> {
  if (oauthTransport(nativeOauthShell(), 'apple') !== 'id-token') {
    throw new CloudApiError(t('errors.cloud.oauthUnavailable'), 400, 'oauth_unavailable')
  }
  try {
    const native = await startNativeApple()
    const sb = supabaseClient()
    const { data, error } = await sb.auth.signInWithIdToken({
      provider: 'apple',
      token: native.idToken,
      nonce: native.nonce,
    })
    if (error || !data.session) throw oauthError(error, t('errors.cloud.loginFailed'))
    return finishSupabaseSession(sb, data.session, input.attestAge16)
  } catch (err) {
    throw oauthError(err, t('errors.cloud.loginFailed'))
  }
}

let webReturnTask: Promise<CloudAccount | null> | null = null

async function finishWebOAuthRedirect(): Promise<CloudAccount | null> {
  if (typeof window === 'undefined' || isNativeShell()) return null
  const url = new URL(window.location.href)
  const code = url.searchParams.get('code')
  const errorCode = url.searchParams.get('error')
  const oauthErrorText = url.searchParams.get('error_description') || errorCode
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const accessToken = hash.get('access_token')
  const refreshToken = hash.get('refresh_token') || ''
  if (!code && !oauthErrorText && !accessToken) return null
  stripOAuthParams()
  const attestAge16 = takeAgeChoice()
  if (oauthErrorText && !code && !accessToken) {
    if (errorCode === 'access_denied' || errorCode === 'cancelled') {
      throw new CloudApiError(t('errors.cloud.oauthCancelled'), 401, 'oauth_cancelled')
    }
    throw new CloudApiError(oauthErrorText, 401, 'login_failed')
  }
  const sb = supabaseClient()
  if (code) {
    const exchanged = await sb.auth.exchangeCodeForSession(code)
    if (exchanged.error || !exchanged.data.session) {
      throw oauthError(exchanged.error, t('errors.cloud.loginFailed'))
    }
    return finishSupabaseSession(sb, exchanged.data.session, attestAge16)
  }
  const restored = await sb.auth.setSession({
    access_token: accessToken || '',
    refresh_token: refreshToken,
  })
  if (restored.error || !restored.data.session) {
    throw oauthError(restored.error, t('errors.cloud.loginFailed'))
  }
  return finishSupabaseSession(sb, restored.data.session, attestAge16)
}

export function cloudFinishOAuthRedirect(): Promise<CloudAccount | null> {
  if (!webReturnTask) webReturnTask = finishWebOAuthRedirect()
  return webReturnTask
}

export { businessApi }
