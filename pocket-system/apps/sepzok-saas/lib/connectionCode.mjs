const PREFIX = 'sepzok-device:v1:'

/**
 * Hosted https or LAN http (never loopback).
 * @param {string} origin
 */
export function assertDialOrigin(origin) {
  const o = String(origin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!o) throw new Error('连接码要求 origin')
  let u
  try {
    u = new URL(o)
  } catch {
    throw new Error('连接码 origin 无效')
  }
  const host = u.hostname
  if (!host || host === '127.0.0.1' || host === 'localhost' || host === '::1') {
    throw new Error('连接码 origin 不得为回环地址')
  }
  if (u.protocol === 'https:') return o
  if (u.protocol === 'http:') return o
  throw new Error('连接码要求 https 或局域网 http origin')
}

/**
 * @param {{ origin?: string, httpsOrigin?: string, anonymousId: string, name?: string }} opts
 */
export function buildConnectionCode(opts) {
  const origin = assertDialOrigin(opts.origin || opts.httpsOrigin || '')
  const anonymousId = String(opts.anonymousId || '').trim()
  if (!anonymousId) throw new Error('连接码要求 anonymous_id')
  const body = {
    sepzokDevice: 'v1',
    deviceId: anonymousId,
    name: String(opts.name || '服务').trim().slice(0, 64) || '服务',
    origin,
    anonymousId,
  }
  const code = PREFIX + JSON.stringify(body)
  assertCodeSafe(code, '')
  return code
}

/**
 * @param {string} code
 * @param {string} [ownerToken]
 */
export function assertCodeSafe(code, ownerToken = '') {
  const text = String(code || '')
  if (!text.startsWith(PREFIX)) {
    throw new Error('连接码前缀错误')
  }
  if (text.includes('127.0.0.1')) throw new Error('连接码含 127.0.0.1')
  if (ownerToken && text.includes(ownerToken)) throw new Error('连接码含 owner_token')
  if (/\/control\b/.test(text)) throw new Error('连接码含控制口路径')
}

export { PREFIX as CONNECTION_CODE_PREFIX }
