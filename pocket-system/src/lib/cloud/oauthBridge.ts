/** Open channels have no OAuth plugin. */

export type OauthNativePayload = {
  ok?: boolean
  provider?: string
  idToken?: string
  nonce?: string
  callbackUrl?: string
  code?: string
}

export async function startAndroidGoogle(_clientId: string): Promise<string> {
  return Promise.reject(Object.assign(new Error('unavailable'), { code: 'oauth_unavailable' }))
}

export async function startNativeApple(): Promise<{ idToken: string; nonce: string }> {
  return Promise.reject(Object.assign(new Error('unavailable'), { code: 'oauth_unavailable' }))
}

export async function startSystemBrowser(_url: string): Promise<string> {
  return Promise.reject(Object.assign(new Error('unavailable'), { code: 'oauth_unavailable' }))
}

export function nativeOauthShell(): 'android' | 'ios' | 'mac' | 'web' {
  return 'web'
}
