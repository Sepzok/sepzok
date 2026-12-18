// @ts-check
const { E2E_AUTH_QUERY, E2E_LOCALE_QUERY, E2E_QUERY } = (() => {
  // Keep query names aligned with src/lib/e2eQuery.ts without importing TS.
  return {
    E2E_QUERY: 'pocket-e2e',
    E2E_AUTH_QUERY: 'pocket-e2e-auth',
    E2E_LOCALE_QUERY: 'pocket-e2e-locale',
  }
})()

/**
 * @param {string} origin
 * @param {{
 *   locale: 'zh-CN' | 'en',
 *   auth?: 'session' | 'login' | 'guest' | 'live',
 *   extra?: Record<string, string>,
 * }} opts
 */
function hostUrl(origin, opts) {
  const url = new URL(origin)
  url.searchParams.set(E2E_QUERY, '1')
  url.searchParams.set(E2E_LOCALE_QUERY, opts.locale)
  url.searchParams.set(E2E_AUTH_QUERY, opts.auth || 'session')
  for (const [key, value] of Object.entries(opts.extra || {})) {
    url.searchParams.set(key, value)
  }
  return url.toString()
}

module.exports = { hostUrl, E2E_QUERY, E2E_AUTH_QUERY, E2E_LOCALE_QUERY }
