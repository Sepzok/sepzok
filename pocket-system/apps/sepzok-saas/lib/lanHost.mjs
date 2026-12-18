import os from 'node:os'

/**
 * Prefer real LAN IPv4 (en0 / eth0 style); skip utun / link-local.
 * @returns {string} empty when none
 */
function isPrivateLan(addr) {
  return (
    addr.startsWith('192.168.') ||
    addr.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(addr)
  )
}

/** LAN IPv4 choices, private addresses first. Skips utun-style 198.18 and link-local. */
export function listLanIPv4Candidates() {
  const ifs = os.networkInterfaces()
  /** @type {string[]} */
  const candidates = []
  for (const rows of Object.values(ifs)) {
    if (!rows) continue
    for (const row of rows) {
      const family = row.family === 'IPv4' || row.family === 4
      if (!family || row.internal) continue
      const addr = String(row.address || '')
      if (!addr || addr.startsWith('169.254.')) continue
      if (addr.startsWith('198.18.')) continue
      if (!candidates.includes(addr)) candidates.push(addr)
    }
  }
  return candidates.sort((a, b) => Number(isPrivateLan(b)) - Number(isPrivateLan(a)))
}

export function pickLanIPv4() {
  return listLanIPv4Candidates()[0] || ''
}

/**
 * Local desktop placeholder HTTPS (no public DNS).
 * @param {string} httpsOrigin
 */
export function isLocalSepzokDevOrigin(httpsOrigin) {
  try {
    const u = new URL(String(httpsOrigin || '').trim())
    return u.protocol === 'https:' && u.hostname.endsWith('.local.sepzok.dev')
  } catch {
    return false
  }
}

/**
 * Dialable wire origin for phone QR (LAN HTTP, not loopback).
 * @param {unknown} wireOrigin
 * @returns {string} empty when not usable
 */
export function dialableLanWireOrigin(wireOrigin) {
  const o = String(wireOrigin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!o.startsWith('http://')) return ''
  try {
    const u = new URL(o)
    const host = u.hostname
    if (!host || host === '127.0.0.1' || host === 'localhost' || host === '::1') {
      return ''
    }
    return o
  } catch {
    return ''
  }
}

/**
 * For *.local.sepzok.dev workers: LAN IPv4 to advertise, or null if not local.
 * @param {string} httpsOrigin
 * @param {Record<string, string | undefined>} [env]
 * @param {() => string} [pick]
 * @returns {string | null}
 */
export function resolveLanAdvertiseForLocalOrigin(
  httpsOrigin,
  env = {},
  pick = pickLanIPv4,
) {
  if (!isLocalSepzokDevOrigin(httpsOrigin)) return null
  const fromEnv = String(env.SEPZOK_SAAS_ADVERTISE_HOST || '')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/:\d+$/, '')
  const lan = fromEnv || String(pick() || '').trim()
  if (!lan) {
    throw new Error('没有可用的局域网地址，无法启动本机节点供手机连接')
  }
  return lan
}
