/**
 * Commercial L2 auth: login, register, phone, invite, logout, getMe.
 */

import {
  getCloudSessionToken as getCloudSessionTokenFromPrefs,
  saveCachedCloudAccount,
  setCloudSessionToken,
  setCloudRefreshToken,
  readReturnedRefreshToken,
  applyReturnedCloudTokens,
  setLastPhone,
  setStoredDiagnosticConsentToken,
  setStoredSessionDetailsConsentToken,
} from './prefs.ts'
import { getOrCreateDeviceId } from './deviceId.ts'
import {
  getSmsVerificationId,
  setSmsVerificationId,
} from './smsVerification.ts'
import type { CloudAccount } from './types.ts'
import { asAccount, patchMe } from './providers/api-client.ts'
import { registrationSeatNotice } from './registrationSeatNotice.ts'
import {
  CloudApiError,
  getCloudProvider,
  setCloudEnabled,
  supportsInviteAccept,
  supportsInviteRedeem,
  supportsSelfRegister,
} from './commercial-core.ts'
import * as honoProvider from './providers/hono-rest.ts'
import * as cloudbaseProvider from './providers/cloudbase.ts'
import * as supabaseProvider from './providers/supabase.ts'
import { t } from '../i18n/runtime.ts'

export function authProvider() {
  const p = getCloudProvider()
  if (p === 'selfhosted') return honoProvider
  if (p === 'supabase') return supabaseProvider
  return cloudbaseProvider
}

export function businessProvider() {
  return authProvider()
}

/**
 * Redeem one-time invite code → session.
 */
export async function cloudRedeemInvite(code: string): Promise<{
  user: CloudAccount
}> {
  if (!supportsInviteRedeem()) {
    throw new CloudApiError(
      t('errors.cloud.inviteRedeemDisabled'),
      501,
      'not_supported',
    )
  }
  const data = await authProvider().businessApi<{
    token: string
    user: CloudAccount
    refreshToken?: string
  }>('account', '/v1/auth/redeem-invite', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ code: code.trim() }),
  })
  setCloudSessionToken(data.token)
  const redeemedRefresh = readReturnedRefreshToken(data)
  if (redeemedRefresh) setCloudRefreshToken(redeemedRefresh)
  const user = asAccount(data.user)
  saveCachedCloudAccount(user)
  try {
    setCloudEnabled(true)
  } catch {
    // Missing API base should not block session write.
  }
  return { user }
}

export async function cloudAcceptInvite(
  token: string,
  password: string,
): Promise<CloudAccount> {
  if (!supportsInviteAccept()) {
    throw new CloudApiError(t('errors.cloud.inviteDisabled'), 400, 'invite_disabled')
  }
  return honoProvider.cloudAcceptInvite(token, password)
}

/** Fail-closed fallback when public auth config cannot be loaded (supabase account gate). */
export function accountCloudUnavailableWhenPublicAuthConfigFetchFails(): {
  accountCloudAvailable: false
  accountCloudMessage: undefined
} {
  return {
    accountCloudAvailable: false,
    accountCloudMessage: undefined,
  }
}

export async function assertAccountCloudGateFromPublicAuthConfig(
  fetchConfig: () => Promise<{
    accountCloudAvailable?: boolean
    accountCloudMessage?: string
  }>,
): Promise<void> {
  const cfg = await fetchConfig().catch(
    () => accountCloudUnavailableWhenPublicAuthConfigFetchFails(),
  )
  if (cfg.accountCloudAvailable === false) {
    throw new CloudApiError(
      cfg.accountCloudMessage || t('errors.cloud.accountCloudUnavailable'),
      403,
      'region_unavailable',
    )
  }
}

async function assertAccountCloudAvailable(): Promise<void> {
  if (getCloudProvider() !== 'supabase') return
  await assertAccountCloudGateFromPublicAuthConfig(() =>
    authProvider().cloudGetPublicAuthConfig(),
  )
}

export async function cloudRegister(
  email: string,
  password: string,
): Promise<CloudAccount> {
  if (!supportsSelfRegister()) {
    throw new CloudApiError(t('errors.cloud.registerDisabled'), 403, 'register_disabled')
  }
  await assertAccountCloudAvailable()
  const cfg = await authProvider()
    .cloudGetPublicAuthConfig()
    .catch(() => ({
      registrationOpen: true as boolean,
      maxUsers: undefined as number | undefined,
      ...accountCloudUnavailableWhenPublicAuthConfigFetchFails(),
    }))
  if (cfg.accountCloudAvailable === false) {
    throw new CloudApiError(
      cfg.accountCloudMessage || t('errors.cloud.accountCloudUnavailable'),
      403,
      'region_unavailable',
    )
  }
  if (cfg.registrationOpen === false) {
    const notice = registrationSeatNotice({
      registrationOpen: cfg.registrationOpen,
      maxUsers: cfg.maxUsers,
      accountCloudAvailable: cfg.accountCloudAvailable,
    })
    if (notice === 'closed') {
      throw new CloudApiError(
        t('errors.cloud.registrationClosed'),
        403,
        'registration_closed',
      )
    }
    throw new CloudApiError(t('errors.cloud.usersFull'), 403, 'users_full')
  }
  return authProvider().cloudRegister(email, password)
}

export async function cloudLogin(
  email: string,
  password: string,
): Promise<CloudAccount> {
  await assertAccountCloudAvailable()
  return authProvider().cloudLogin(email, password)
}

export async function cloudLoginWithGoogle(input: {
  clientId: string
  attestAge16: boolean
}): Promise<CloudAccount> {
  await assertAccountCloudAvailable()
  if (getCloudProvider() !== 'supabase') {
    throw new CloudApiError(t('errors.cloud.oauthUnavailable'), 400, 'oauth_unavailable')
  }
  return supabaseProvider.cloudLoginWithGoogle(input)
}

export async function cloudLoginWithApple(input: {
  attestAge16: boolean
}): Promise<CloudAccount> {
  await assertAccountCloudAvailable()
  if (getCloudProvider() !== 'supabase') {
    throw new CloudApiError(t('errors.cloud.oauthUnavailable'), 400, 'oauth_unavailable')
  }
  return supabaseProvider.cloudLoginWithApple(input)
}

export async function cloudFinishOAuthRedirect(): Promise<CloudAccount | null> {
  if (getCloudProvider() !== 'supabase') return null
  await assertAccountCloudAvailable()
  return supabaseProvider.cloudFinishOAuthRedirect()
}

export async function cloudPhoneLogin(input: {
  phone: string
  inviteCode?: string
  smsCode?: string
}): Promise<{ user: CloudAccount }> {
  await assertAccountCloudAvailable()
  if (import.meta.env.DEV) {
    const { tryE2eMockPhoneLogin } = await import('../e2eAuth.ts')
    const mocked = tryE2eMockPhoneLogin(input)
    if (mocked) return mocked
  }
  const data = await authProvider().businessApi<{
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
  const user = asAccount(data.user)
  saveCachedCloudAccount(user)
  setSmsVerificationId(null)
  setLastPhone(input.phone)
  try {
    setCloudEnabled(true)
  } catch {
    /* missing API base should not block session write */
  }
  return {
    user,
  }
}

export async function cloudFusionToken(
  platform: 'Android' | 'iOS',
): Promise<{ authToken: string; schemeCode: string }> {
  await assertAccountCloudAvailable()
  return authProvider().businessApi<{ authToken: string; schemeCode: string }>(
    'account',
    '/v1/auth/phone/fusion/token',
    {
      method: 'POST',
      auth: false,
      body: JSON.stringify({
        platform,
        deviceId: getOrCreateDeviceId(),
      }),
    },
  )
}

export async function cloudFusionLogin(
  verifyToken: string,
  input?: { inviteCode?: string },
): Promise<{ user: CloudAccount }> {
  await assertAccountCloudAvailable()
  const inviteCode = input?.inviteCode?.trim()
  const data = await authProvider().businessApi<{
    token: string
    refreshToken?: string
    user: CloudAccount
  }>('account', '/v1/auth/phone/fusion/login', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({
      verifyToken,
      deviceId: getOrCreateDeviceId(),
      ...(inviteCode ? { inviteCode } : {}),
    }),
  })
  return { user: applyFusionLoginBody(data) }
}

/** Persist a fusion login body the native carrier flow already fetched. */
export function applyFusionLoginBody(data: {
  token?: unknown
  refreshToken?: unknown
  refresh_token?: unknown
  user?: unknown
}): CloudAccount {
  if (!applyReturnedCloudTokens(data)) {
    throw new CloudApiError('登录未返回长期会话', 502, 'no_refresh_token')
  }
  const user = asAccount(data.user)
  saveCachedCloudAccount(user)
  if (user.phone) setLastPhone(user.phone)
  try {
    setCloudEnabled(true)
  } catch {
    /* missing API base should not block session write */
  }
  return user
}

export async function cloudSendPhoneCode(phone: string): Promise<void> {
  if (import.meta.env.DEV) {
    const { tryE2eMockSendPhoneCode } = await import('../e2eAuth.ts')
    if (tryE2eMockSendPhoneCode(phone)) return
  }
  const data = await authProvider().businessApi<{
    ok?: boolean
    verificationId?: string
  }>('account', '/v1/auth/phone/send-code', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ phone, deviceId: getOrCreateDeviceId() }),
  })
  setSmsVerificationId(data.verificationId || null)
}

/**
 * Intl email OTP only (`getCloudProvider() === 'supabase'` = cell GoTrue).
 * Not hosted Supabase; CN / selfhost throw `emailOtpUnavailable`.
 */
export async function cloudSendEmailCode(
  email: string,
  options?: { allowCreate?: boolean },
): Promise<void> {
  await assertAccountCloudAvailable()
  if (getCloudProvider() !== 'supabase') {
    throw new CloudApiError(
      t('errors.cloud.emailOtpUnavailable'),
      501,
      'not_supported',
    )
  }
  return supabaseProvider.cloudSendEmailCode(email, options)
}

export async function cloudLoginWithEmailOtp(input: {
  email: string
  code: string
}): Promise<CloudAccount> {
  await assertAccountCloudAvailable()
  if (getCloudProvider() !== 'supabase') {
    throw new CloudApiError(
      t('errors.cloud.emailOtpUnavailable'),
      501,
      'not_supported',
    )
  }
  return supabaseProvider.cloudLoginWithEmailOtp(input)
}

export async function cloudRegisterWithEmailOtp(input: {
  email: string
  password: string
  code: string
  attestAge16: boolean
}): Promise<CloudAccount> {
  if (!supportsSelfRegister()) {
    throw new CloudApiError(t('errors.cloud.registerDisabled'), 403, 'register_disabled')
  }
  await assertAccountCloudAvailable()
  if (getCloudProvider() !== 'supabase') {
    throw new CloudApiError(
      t('errors.cloud.emailOtpUnavailable'),
      501,
      'not_supported',
    )
  }
  const cfg = await authProvider()
    .cloudGetPublicAuthConfig()
    .catch(() => ({
      registrationOpen: true as boolean,
      maxUsers: undefined as number | undefined,
      ...accountCloudUnavailableWhenPublicAuthConfigFetchFails(),
    }))
  if (cfg.accountCloudAvailable === false) {
    throw new CloudApiError(
      cfg.accountCloudMessage || t('errors.cloud.accountCloudUnavailable'),
      403,
      'region_unavailable',
    )
  }
  if (cfg.registrationOpen === false) {
    const notice = registrationSeatNotice({
      registrationOpen: cfg.registrationOpen,
      maxUsers: cfg.maxUsers,
      accountCloudAvailable: cfg.accountCloudAvailable,
    })
    if (notice === 'closed') {
      throw new CloudApiError(
        t('errors.cloud.registrationClosed'),
        403,
        'registration_closed',
      )
    }
    throw new CloudApiError(t('errors.cloud.usersFull'), 403, 'users_full')
  }
  return supabaseProvider.cloudRegisterWithEmailOtp(input)
}

/**
 * Intl email password recovery only (cell GoTrue).
 * Not hosted Supabase; CN / selfhost throw `emailOtpUnavailable`.
 */
export async function cloudSendEmailResetCode(email: string): Promise<void> {
  await assertAccountCloudAvailable()
  if (getCloudProvider() !== 'supabase') {
    throw new CloudApiError(
      t('errors.cloud.emailOtpUnavailable'),
      501,
      'not_supported',
    )
  }
  return supabaseProvider.cloudSendEmailResetCode(email)
}

export async function cloudResetPasswordWithEmailOtp(input: {
  email: string
  code: string
  password: string
}): Promise<CloudAccount> {
  await assertAccountCloudAvailable()
  if (getCloudProvider() !== 'supabase') {
    throw new CloudApiError(
      t('errors.cloud.emailOtpUnavailable'),
      501,
      'not_supported',
    )
  }
  return supabaseProvider.cloudResetPasswordWithEmailOtp(input)
}

export async function cloudSendResetCode(): Promise<void> {
  await authProvider().businessApi('account', '/v1/auth/phone/reset/send-code', {
    method: 'POST',
    body: JSON.stringify({}),
  })
}

export async function cloudResetPassword(input: {
  code: string
  password: string
}): Promise<void> {
  await authProvider().businessApi('account', '/v1/auth/phone/reset', {
    method: 'POST',
    body: JSON.stringify({
      code: input.code,
      password: input.password,
    }),
  })
}

export async function cloudSendChangePhoneCode(phone: string): Promise<void> {
  await authProvider().businessApi('account', '/v1/auth/phone/change/send-code', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  })
}

export async function cloudChangePhone(input: {
  phone: string
  code: string
}): Promise<CloudAccount> {
  await authProvider().businessApi('account', '/v1/auth/phone/change', {
    method: 'POST',
    body: JSON.stringify({
      phone: input.phone,
      code: input.code,
    }),
  })
  const me = await cloudGetMe()
  if (!me) {
    throw new CloudApiError('需要登录', 401, 'unauthorized')
  }
  saveCachedCloudAccount(me)
  setLastPhone(input.phone)
  return me
}

export async function cloudLogout(): Promise<void> {
  await authProvider().cloudLogout()
  setStoredDiagnosticConsentToken(null)
  setStoredSessionDetailsConsentToken(null)
  // Login owns online enablement: sign-out turns online services off.
  try {
    setCloudEnabled(false)
  } catch {
    // Missing API base should not block local session clear.
  }
}

export async function cloudPatchMe(input: {
  displayName: string
}): Promise<CloudAccount> {
  return patchMe(input)
}

export async function cloudDeleteAccount(): Promise<void> {
  await authProvider().businessApi<{ ok?: boolean }>('account', '/v1/me', {
    method: 'DELETE',
  })
  await cloudLogout()
}

export async function cloudGetMe(): Promise<CloudAccount | null> {
  if (!getCloudSessionTokenFromPrefs()) return null
  if (import.meta.env.DEV) {
    const { tryE2eMockGetMe } = await import('../e2eAuth.ts')
    const mocked = tryE2eMockGetMe()
    if (mocked) return mocked
  }
  try {
    return await authProvider().cloudGetMe()
  } catch (err) {
    if (err instanceof CloudApiError && err.status === 401) {
      return null
    }
    throw err
  }
}
