/** Open channels have no native OAuth transport. */

export type OauthShell = 'web' | 'android' | 'ios' | 'mac'
export type OauthProviderId = 'google' | 'apple'
export type OauthTransport = 'id-token' | 'system-browser' | 'web-redirect'

export const NATIVE_OAUTH_REDIRECT = ''
export const OAUTH_AGE_STORAGE_KEY = 'sepzok.oauth.age16'

export function oauthTransport(
  _shell: OauthShell,
  _provider: OauthProviderId,
): OauthTransport {
  return 'web-redirect'
}

export function parseOauthProviders(_raw: unknown): OauthProviderId[] {
  return []
}
