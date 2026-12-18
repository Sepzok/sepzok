/**
 * Outbound invoke targets.
 * https is the normal scheme. http is only for a model server on this machine.
 * Every redirect is checked again. Credential headers stay on the same host.
 */

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const MAX_REDIRECTS = 5

export function isLoopbackHostname(hostname) {
  const host = String(hostname || '')
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
  return LOOPBACK_HOSTS.has(host)
}

export function assertInvokeTarget(raw) {
  let url
  try {
    url = raw instanceof URL ? raw : new URL(String(raw))
  } catch {
    throw new Error('连接地址无效')
  }
  if (url.username || url.password) {
    throw new Error('连接地址无效')
  }
  if (url.protocol === 'https:') return url
  if (url.protocol === 'http:' && isLoopbackHostname(url.hostname)) return url
  throw new Error(
    '连接地址只允许 https，本机模型服务可使用 http://127.0.0.1 或 http://localhost',
  )
}

function headerRecord(headers) {
  if (!headers) return {}
  if (typeof headers.forEach === 'function') {
    const out = {}
    headers.forEach((value, key) => {
      out[key] = value
    })
    return out
  }
  return { ...headers }
}

export function omitCredentialHeaders(headers, names) {
  const drop = new Set((names || []).map((name) => String(name).toLowerCase()))
  const next = {}
  for (const [key, value] of Object.entries(headerRecord(headers))) {
    if (drop.has(key.toLowerCase())) continue
    next[key] = value
  }
  return next
}

function sameHost(a, b) {
  return a.hostname.toLowerCase() === b.hostname.toLowerCase()
}

/**
 * @param {string|URL} url
 * @param {RequestInit} init
 * @param {string[]} credentialHeaderNames headers injected from stored credentials
 */
export async function fetchInvoke(url, init = {}, credentialHeaderNames = []) {
  let current = assertInvokeTarget(url)
  let headers = headerRecord(init.headers)
  let method = init.method || 'GET'
  let body = init.body
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const res = await fetch(current.href, {
      method,
      headers,
      body,
      redirect: 'manual',
      signal: init.signal,
    })
    if (!REDIRECT_STATUSES.has(res.status)) return res
    if (hop === MAX_REDIRECTS) throw new Error('连接重定向次数过多')
    const location = res.headers.get('location')
    if (!location) throw new Error('连接重定向失败')
    const next = assertInvokeTarget(new URL(location, current))
    await res.body?.cancel?.().catch(() => {})
    if (!sameHost(current, next)) {
      headers = omitCredentialHeaders(headers, credentialHeaderNames)
    }
    if (
      res.status === 303 ||
      ((res.status === 301 || res.status === 302) && method !== 'GET' && method !== 'HEAD')
    ) {
      method = 'GET'
      body = undefined
      delete headers['Content-Type']
      delete headers['content-type']
    }
    current = next
  }
  throw new Error('连接重定向次数过多')
}
