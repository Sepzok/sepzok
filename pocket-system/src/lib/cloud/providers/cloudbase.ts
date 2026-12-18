import type { CloudAccount } from '../types.ts'
import { t } from '../../i18n/runtime.ts'
import { CloudApiError, formatUnknownError } from '../commercial-core.ts'
import {
  beginLoginDebugAttempt,
  currentLoginDebugAttemptId,
  reportLoginDebug,
} from '../loginDebug.ts'
import {
  businessApi,
  fetchCloudHealth,
  fetchMe,
  fetchPublicAuthConfig,
  passwordLoginViaApi,
  logoutViaApi,
} from './api-client.ts'

/**
 * CloudBase password login via pocket-api proxy (not browser JS SDK).
 *
 * Trial CloudBase packages cannot CreateAuthDomain for Android WebView
 * origin https://appassets.androidplatform.net — client SDK sign-in fails
 * with "Failed to fetch". Server-side POST /auth/v1/signin avoids that.
 */
export async function cloudLogin(
  email: string,
  password: string,
): Promise<CloudAccount> {
  const attemptId = beginLoginDebugAttempt()
  let phase: 'sdk_init' | 'sign_in' | 'token_extract' | 'fetch_me' = 'sign_in'
  try {
    reportLoginDebug({
      phase: 'sign_in',
      message: 'proxy_login_start',
      attemptId,
    })
    const user = await passwordLoginViaApi(email.trim(), password)
    reportLoginDebug({
      phase: 'fetch_me',
      message: 'proxy_login_ok',
      attemptId,
    })
    return user
  } catch (err) {
    const status = err instanceof CloudApiError ? err.status : undefined
    const code =
      err instanceof CloudApiError && err.code ? err.code : 'login_failed'
    reportLoginDebug({
      phase,
      code,
      status,
      message: formatUnknownError(err, t('errors.cloud.loginFailed')),
      attemptId: currentLoginDebugAttemptId(),
    })
    if (err instanceof CloudApiError) throw err
    throw new CloudApiError(
      formatUnknownError(err, t('errors.cloud.loginFailed')),
      401,
      'login_failed',
    )
  }
}

export async function cloudLogout(): Promise<void> {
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
    t('errors.cloud.inviteUseCloudbaseConsole'),
    400,
    'invite_disabled',
  )
}

export async function cloudRegister(
  _email: string,
  _password: string,
): Promise<CloudAccount> {
  throw new CloudApiError(
    t('errors.cloud.registerDisabledCn'),
    403,
    'register_disabled',
  )
}

export { businessApi }
