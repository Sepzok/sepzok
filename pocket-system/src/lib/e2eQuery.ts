export const E2E_QUERY = 'pocket-e2e'
export const E2E_AUTH_QUERY = 'pocket-e2e-auth'
export const E2E_LOCALE_QUERY = 'pocket-e2e-locale'

export const E2E_AUTH_MODES = ['session', 'login', 'guest', 'live'] as const
export type E2eAuthMode = (typeof E2E_AUTH_MODES)[number]

export type E2eLocale = 'zh-CN' | 'en'

export type ParsedE2eQuery = {
  enabled: boolean
  auth: E2eAuthMode | null
  locale: E2eLocale | null
}

function paramsFrom(search: string): URLSearchParams {
  const raw = search.startsWith('?') ? search : `?${search}`
  return new URLSearchParams(raw)
}

export function parseE2eAuthMode(raw: string | null): E2eAuthMode | null {
  if (raw == null || raw.trim() === '') return null
  const mode = raw.trim()
  if (
    mode === 'session' ||
    mode === 'login' ||
    mode === 'guest' ||
    mode === 'live'
  ) {
    return mode
  }
  throw new Error(
    `pocket-e2e-auth must be session|login|guest|live, got ${JSON.stringify(raw)}`,
  )
}

export function parseE2eLocale(raw: string | null): E2eLocale | null {
  if (raw == null || raw.trim() === '') return null
  const locale = raw.trim()
  if (locale === 'zh-CN' || locale === 'en') return locale
  throw new Error(`pocket-e2e-locale must be zh-CN|en, got ${JSON.stringify(raw)}`)
}

export function parseE2eQuery(search: string): ParsedE2eQuery {
  const params = paramsFrom(search)
  const flag = params.get(E2E_QUERY)
  const auth = parseE2eAuthMode(params.get(E2E_AUTH_QUERY))
  const locale = parseE2eLocale(params.get(E2E_LOCALE_QUERY))
  const enabled = flag === '1' || auth != null || locale != null
  return { enabled, auth, locale }
}

export function resolveE2eAuthMode(parsed: ParsedE2eQuery): E2eAuthMode {
  if (parsed.auth) return parsed.auth
  return 'session'
}

/** DEV boot writes `dataset.pocketE2e`. Production never sets it. */
export function isE2eBootSurface(): boolean {
  if (typeof document === 'undefined') return false
  return document.documentElement.dataset.pocketE2e === '1'
}

/** DEV boot writes `dataset.pocketE2eAuth`. Production never sets it. */
export function isE2eLoginSurface(): boolean {
  if (typeof document === 'undefined') return false
  return document.documentElement.dataset.pocketE2eAuth === 'login'
}
