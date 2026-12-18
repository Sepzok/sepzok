/**
 * Phone reachability for HTTP sites whose menu URL is loopback:
 * 1) Prefer LAN rewrite when advertiseHost:port accepts connections (hubs bind 0.0.0.0).
 * 2) Else reverse-proxy through the Sepzok node wire origin (stream; rewrite HTML only).
 */
import http from 'node:http'
import net from 'node:net'

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1'])

/**
 * Phone iframes webpage URLs. Loopback on the node host is not the phone.
 * When the worker advertises a LAN host, retarget 127.0.0.1 / localhost only.
 *
 * @param {string} url
 * @param {string} advertiseHost LAN IPv4 or hostname (no scheme/port)
 * @returns {string}
 */
export function rewriteLoopbackUrlForAdvertise(url, advertiseHost) {
  const host = String(advertiseHost || '')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')
    .replace(/:\d+$/, '')
  const raw = String(url || '').trim()
  if (!host || !raw) return raw
  try {
    const u = new URL(raw)
    const h = u.hostname
    if (h !== '127.0.0.1' && h !== 'localhost' && h !== '::1') return raw
    u.hostname = host
    return u.toString()
  } catch {
    return raw
  }
}

/** Max HTML bytes to buffer for URL rewrite on the proxy path. */
export const LOOPBACK_HTML_REWRITE_MAX_BYTES = 2_000_000

/**
 * @param {string} url
 */
export function isLoopbackHttpUrl(url) {
  try {
    const u = new URL(String(url || '').trim())
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
    return LOOPBACK_HOSTS.has(u.hostname)
  } catch {
    return false
  }
}

/**
 * Page base is `/v1/p/<ticket>`; proxy pages only exist under a ticket.
 *
 * @param {string} pageBase
 */
function requirePageBase(pageBase) {
  const base = String(pageBase || '').trim()
  if (!/^\/v1\/p\/[0-9a-f]{32}$/.test(base)) {
    throw new Error('loopback proxy needs a page ticket base')
  }
  return base
}

/**
 * Public URL the phone iframe should load (on the node wire origin).
 *
 * @param {string} phoneOrigin e.g. http://192.168.1.188:54387
 * @param {string} targetUrl e.g. http://127.0.0.1:39188/android
 * @param {string} pageBase `/v1/p/<ticket>`
 */
export function buildLoopbackProxyPublicUrl(phoneOrigin, targetUrl, pageBase) {
  const base = requirePageBase(pageBase)
  const origin = String(phoneOrigin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!origin) return String(targetUrl || '').trim()
  let u
  try {
    u = new URL(String(targetUrl || '').trim())
  } catch {
    return String(targetUrl || '').trim()
  }
  if (!LOOPBACK_HOSTS.has(u.hostname)) return u.toString()
  const port = u.port || (u.protocol === 'https:' ? '443' : '80')
  const path = `${u.pathname || '/'}${u.search || ''}`
  const suffix = path.startsWith('/') ? path : `/${path}`
  return `${origin}${base}/loopback-proxy/${port}${suffix}`
}

/**
 * @param {string} restPath path below the ticket, e.g. `/loopback-proxy/39188/x`
 * @returns {{ port: number, upstreamPath: string } | null}
 */
export function parseLoopbackProxyPath(restPath) {
  const m = /^\/loopback-proxy\/(\d+)(\/.*)?$/.exec(String(restPath || ''))
  if (!m) return null
  const port = Number(m[1])
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null
  const rest = m[2] && m[2].length ? m[2] : '/'
  return { port, upstreamPath: rest }
}

/**
 * Rewrite Location / HTML so the phone stays on the node proxy prefix.
 * Only touch URL-ish contexts — never every `/…` (breaks JS regex literals).
 *
 * @param {string} text
 * @param {number} port
 * @param {string} pageBase `/v1/p/<ticket>`
 */
export function rewriteLoopbackProxyText(text, port, pageBase) {
  const base = requirePageBase(pageBase)
  const p = Number(port)
  if (!Number.isInteger(p) || p < 1 || p > 65535) return String(text || '')
  const prefix = `${base}/loopback-proxy/${p}`
  let out = String(text || '')
  out = out.split(`http://127.0.0.1:${p}`).join(prefix)
  out = out.split(`http://localhost:${p}`).join(prefix)
  out = out.split(`http://[::1]:${p}`).join(prefix)
  out = out.replace(
    /\b(href|src|action|poster|formaction|data-href|data-src|data-url)\s*=\s*(["'])\/(?!\/|v1\/p\/)/gi,
    `$1=$2${prefix}/`,
  )
  out = out.replace(
    /\burl\(\s*(['"]?)\/(?!\/|v1\/p\/)/gi,
    (_m, q) => `url(${q || ''}${prefix}/`,
  )
  out = out.replace(
    /(['"`])\/(?!\/|v1\/p\/)([A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~:@!$&()*+,;=/?#-]*)?)\1/g,
    `$1${prefix}/$2$1`,
  )
  out = out.replace(
    /\b(location(?:\.href)?)\s*=\s*(["'`])\/(?!\/|v1\/p\/)/g,
    `$1=$2${prefix}/`,
  )
  return out
}

/**
 * Only HTML is rewritten on the proxy path (small docs). JSON / streams pass through.
 * @param {string} contentType
 */
export function shouldRewriteLoopbackBody(contentType) {
  const ct = String(contentType || '')
    .split(';')[0]
    .trim()
    .toLowerCase()
  return ct === 'text/html' || ct === 'application/xhtml+xml'
}

/**
 * @param {string} contentType
 * @param {number} [contentLength]
 */
export function shouldBufferRewriteLoopbackBody(contentType, contentLength) {
  if (!shouldRewriteLoopbackBody(contentType)) return false
  const n = Number(contentLength)
  // Require Content-Length so we never partially consume a stream we cannot rewrite.
  if (!Number.isFinite(n) || n <= 0) return false
  if (n > LOOPBACK_HTML_REWRITE_MAX_BYTES) return false
  return true
}

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'content-encoding',
  'content-length',
  'host',
])

/**
 * @param {Headers | Record<string, string | string[] | undefined> | http.IncomingHttpHeaders} headers
 * @param {number} port
 * @param {string} pageBase `/v1/p/<ticket>`
 * @returns {Record<string, string>}
 */
export function rewriteLoopbackResponseHeaders(headers, port, pageBase) {
  const base = requirePageBase(pageBase)
  /** @type {Record<string, string>} */
  const out = {}
  /** @type {Array<[string, string]>} */
  let entries = []
  if (headers && typeof /** @type {{ entries?: unknown }} */ (headers).entries === 'function') {
    entries = [.../** @type {Headers} */ (headers).entries()]
  } else if (headers && typeof headers === 'object') {
    for (const [rawKey, rawVal] of Object.entries(
      /** @type {Record<string, string | string[] | undefined>} */ (headers),
    )) {
      if (Array.isArray(rawVal)) {
        if (rawVal[0] != null) entries.push([rawKey, String(rawVal[0])])
      } else if (rawVal != null) {
        entries.push([rawKey, String(rawVal)])
      }
    }
  }
  for (const [rawKey, rawVal] of entries) {
    const key = String(rawKey || '').toLowerCase()
    if (HOP_BY_HOP.has(key)) continue
    // Ticketed pages are same-origin; never forward a wildcard CORS grant.
    if (key.startsWith('access-control-')) continue
    let val = String(rawVal ?? '')
    if (key === 'location') {
      val = rewriteLoopbackProxyText(val, port, base)
      if (val.startsWith('/') && !val.startsWith(`${base}/loopback-proxy/${port}`)) {
        val = `${base}/loopback-proxy/${port}${val}`
      }
    }
    out[key] = val
  }
  return out
}

/**
 * @param {string} host
 * @param {number} port
 * @param {number} [timeoutMs]
 * @returns {Promise<boolean>}
 */
export function probeTcpOpen(host, port, timeoutMs = 200) {
  const h = String(host || '').trim()
  const p = Number(port)
  if (!h || !Number.isInteger(p) || p < 1 || p > 65535) return Promise.resolve(false)
  return new Promise((resolve) => {
    const socket = net.connect({ host: h, port: p })
    let done = false
    const finish = (ok) => {
      if (done) return
      done = true
      try {
        socket.destroy()
      } catch {
        /* ignore */
      }
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

/**
 * Pick the phone webpage URL: LAN rewrite when the port is open on advertiseHost,
 * else node loopback proxy.
 *
 * @param {{
 *   rawUrl: string,
 *   advertiseHost?: string,
 *   phoneUiOrigin?: string,
 *   pageBase?: string,
 *   probe?: (host: string, port: number) => Promise<boolean>,
 * }} opts
 * @returns {Promise<{ url: string, via: 'direct' | 'lan' | 'proxy' | 'raw', proxyPort?: number }>}
 */
export async function resolvePhoneWebpageUrl(opts) {
  const raw = String(opts.rawUrl || '').trim()
  if (!raw) return { url: '', via: 'raw' }
  if (!isLoopbackHttpUrl(raw)) return { url: raw, via: 'direct' }

  const advertiseHost = String(opts.advertiseHost || '')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')
    .replace(/:\d+$/, '')
  const phoneOrigin = String(opts.phoneUiOrigin || '')
    .trim()
    .replace(/\/+$/, '')
  const probe = opts.probe || probeTcpOpen

  const rewritten = rewriteLoopbackUrlForAdvertise(raw, advertiseHost)
  if (advertiseHost && rewritten !== raw) {
    try {
      const u = new URL(rewritten)
      const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80))
      const open = await probe(advertiseHost, port)
      if (open) return { url: rewritten, via: 'lan' }
    } catch {
      /* fall through */
    }
  }

  if (phoneOrigin) {
    const u = new URL(raw)
    return {
      url: buildLoopbackProxyPublicUrl(phoneOrigin, raw, opts.pageBase || ''),
      via: 'proxy',
      proxyPort: Number(u.port || (u.protocol === 'https:' ? 443 : 80)),
    }
  }
  return { url: rewritten || raw, via: advertiseHost ? 'lan' : 'raw' }
}

/**
 * Open upstream on 127.0.0.1. HTML (small) is buffered + rewritten; other bodies stream.
 *
 * @param {{
 *   port: number,
 *   pathWithQuery: string,
 *   pageBase: string,
 *   method?: string,
 *   headers?: Record<string, string | string[] | undefined>,
 *   body?: Buffer | null,
 *   signal?: AbortSignal,
 * }} opts
 * @returns {Promise<{
 *   status: number,
 *   headers: Record<string, string>,
 *   body: Buffer | import('node:stream').Readable,
 *   streamed: boolean,
 * }>}
 */
export function openLoopbackUpstream(opts) {
  const pageBase = requirePageBase(opts.pageBase)
  const port = Number(opts.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    const err = new Error('非法端口')
    // @ts-expect-error attach
    err.status = 400
    return Promise.reject(err)
  }
  const pathWithQuery = String(opts.pathWithQuery || '/')
  if (!pathWithQuery.startsWith('/')) {
    const err = new Error('非法路径')
    // @ts-expect-error attach
    err.status = 400
    return Promise.reject(err)
  }
  const method = String(opts.method || 'GET').toUpperCase()
  /** @type {Record<string, string>} */
  const headers = { Accept: '*/*' }
  for (const [k, v] of Object.entries(opts.headers || {})) {
    const key = String(k || '').toLowerCase()
    if (!key || HOP_BY_HOP.has(key)) continue
    if (key === 'origin' || key === 'referer') continue
    if (Array.isArray(v)) {
      if (v[0] != null) headers[key] = String(v[0])
    } else if (v != null) {
      headers[key] = String(v)
    }
  }
  headers.host = `127.0.0.1:${port}`

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: pathWithQuery,
        method,
        headers,
      },
      (ures) => {
        const contentType = String(ures.headers['content-type'] || '')
        const contentLength = Number(ures.headers['content-length'] || NaN)
        const outHeaders = rewriteLoopbackResponseHeaders(ures.headers, port, pageBase)
        if (contentType) outHeaders['content-type'] = contentType
        outHeaders['cache-control'] = 'no-store'
        const status = ures.statusCode || 502

        if (shouldBufferRewriteLoopbackBody(contentType, contentLength)) {
          /** @type {Buffer[]} */
          const chunks = []
          ures.on('data', (c) => {
            chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c))
          })
          ures.on('end', () => {
            let bodyBuf = Buffer.concat(chunks)
            if (bodyBuf.length) {
              bodyBuf = Buffer.from(
                rewriteLoopbackProxyText(bodyBuf.toString('utf8'), port, pageBase),
                'utf8',
              )
            }
            resolve({
              status,
              headers: outHeaders,
              body: bodyBuf,
              streamed: false,
            })
          })
          ures.on('error', reject)
          return
        }

        resolve({
          status,
          headers: outHeaders,
          body: ures,
          streamed: true,
        })
      },
    )
    req.on('error', reject)
    if (opts.signal) {
      if (opts.signal.aborted) {
        req.destroy()
        reject(Object.assign(new Error('aborted'), { status: 499 }))
        return
      }
      opts.signal.addEventListener(
        'abort',
        () => {
          req.destroy()
        },
        { once: true },
      )
    }
    if (
      opts.body &&
      method !== 'GET' &&
      method !== 'HEAD' &&
      method !== 'OPTIONS'
    ) {
      req.end(opts.body)
    } else {
      req.end()
    }
  })
}

/**
 * Buffering helper for unit tests (always returns Buffer body).
 *
 * @param {{
 *   port: number,
 *   pathWithQuery: string,
 *   pageBase: string,
 *   method?: string,
 *   headers?: Record<string, string | string[] | undefined>,
 *   body?: Buffer | null,
 *   signal?: AbortSignal,
 * }} opts
 */
export async function fetchLoopbackUpstream(opts) {
  const opened = await openLoopbackUpstream(opts)
  if (Buffer.isBuffer(opened.body)) {
    return {
      status: opened.status,
      headers: opened.headers,
      body: opened.body,
    }
  }
  /** @type {Buffer[]} */
  const chunks = []
  for await (const c of opened.body) {
    chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c))
  }
  return {
    status: opened.status,
    headers: opened.headers,
    body: Buffer.concat(chunks),
  }
}
