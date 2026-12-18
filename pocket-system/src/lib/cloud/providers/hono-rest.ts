import type { CloudAccount } from '../types.ts'
import { saveCachedCloudAccount, setCloudSessionToken } from '../prefs.ts'
import {
  asAccount,
  businessApi,
  fetchMe,
  fetchCloudHealth,
  fetchPublicAuthConfig,
  passwordLoginViaApi,
  logoutViaApi,
} from './api-client.ts'

export async function cloudGetHealth() {
  return fetchCloudHealth()
}

export async function cloudGetPublicAuthConfig(options?: { fresh?: boolean }) {
  return fetchPublicAuthConfig(options)
}

export async function cloudAcceptInvite(
  token: string,
  password: string,
): Promise<CloudAccount> {
  const data = await businessApi<{ token: string; user: CloudAccount }>(
    'account',
    '/v1/auth/accept-invite',
    {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ token, password }),
    },
  )
  setCloudSessionToken(data.token)
  const user = asAccount(data.user)
  saveCachedCloudAccount(user)
  return user
}

export async function cloudRegister(
  email: string,
  password: string,
): Promise<CloudAccount> {
  const data = await businessApi<{ token: string; user: CloudAccount }>(
    'account',
    '/v1/auth/register',
    {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, password }),
    },
  )
  setCloudSessionToken(data.token)
  const user = asAccount(data.user)
  saveCachedCloudAccount(user)
  return user
}

export async function cloudLogin(
  email: string,
  password: string,
): Promise<CloudAccount> {
  return passwordLoginViaApi(email, password)
}

export async function cloudLogout(): Promise<void> {
  return logoutViaApi()
}

export async function cloudGetMe(): Promise<CloudAccount | null> {
  return fetchMe()
}

export { businessApi }
