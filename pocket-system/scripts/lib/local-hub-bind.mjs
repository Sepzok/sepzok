/**
 * Listen bind for Session Views local hubs (device / release / path board).
 * Default LAN (`0.0.0.0`) so phones can open the advertise host:port directly.
 * Opt out with env `=127.0.0.1` when a hub must stay loopback-only.
 */

/** Default product bind — reachable after space-open rewrites 127.0.0.1 → LAN IP. */
export const LOCAL_HUB_LISTEN_DEFAULT = '0.0.0.0'

/**
 * @param {string | undefined} raw env value
 * @param {string} [fallback]
 */
export function resolveHubListenHost(raw, fallback = LOCAL_HUB_LISTEN_DEFAULT) {
  const v = String(raw ?? '')
    .trim()
    .toLowerCase()
  if (!v) return fallback
  if (v === 'lan' || v === 'all' || v === '*') return '0.0.0.0'
  if (v === 'loopback' || v === 'local') return '127.0.0.1'
  if (v === '0.0.0.0' || v === '127.0.0.1' || v === '::' || v === '::1') return v
  // Hostname / IPv4 literal — pass through for advanced binds.
  return String(raw).trim()
}

/**
 * True when the listen host accepts non-loopback clients.
 * @param {string} host
 */
export function hubListenIsLanReachable(host) {
  const h = String(host || '').trim().toLowerCase()
  return h === '0.0.0.0' || h === '::' || (h !== '' && h !== '127.0.0.1' && h !== 'localhost' && h !== '::1')
}

/**
 * Log line helper: show loopback URL for the operator on the same machine.
 * @param {number} port
 * @param {string} [pathSuffix]
 */
export function hubLoopbackUrl(port, pathSuffix = '/') {
  const path = pathSuffix.startsWith('/') ? pathSuffix : `/${pathSuffix}`
  return `http://127.0.0.1:${port}${path}`
}
