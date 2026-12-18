const LOCAL_SCHEMES = new Set(['data', 'blob', 'about', 'file', 'pocket'])
const NETWORK_SCHEMES = new Set(['http', 'https', 'ws', 'wss'])
const LOCAL_HOSTS = new Set(['appassets.androidplatform.net'])
const SENSITIVE_QUERY =
  /^(?:.*(?:token|secret|password|passwd|authorization)|api[_-]?key|access[_-]?key|refresh)$/i
const MAX_URL_CHARS = 2000

export function currentPageOrigin(): string {
  try {
    if (typeof location !== 'undefined' && location.origin) return location.origin
  } catch {
    /* ignore */
  }
  return ''
}

export function resolveNetworkHref(input: string, origin = currentPageOrigin()): string {
  try {
    return new URL(input, origin || undefined).href
  } catch {
    return input
  }
}

export function classifyNetworkUrl(
  input: string,
  origin = currentPageOrigin(),
): 'local' | 'remote' {
  let url: URL
  try {
    url = new URL(input, origin || undefined)
  } catch {
    return 'remote'
  }
  const scheme = url.protocol.replace(/:$/, '').toLowerCase()
  if (LOCAL_SCHEMES.has(scheme)) return 'local'
  if (!NETWORK_SCHEMES.has(scheme)) return 'local'
  if (LOCAL_HOSTS.has(url.hostname.toLowerCase())) return 'local'
  if (origin) {
    try {
      if (url.origin === new URL(origin).origin) return 'local'
    } catch {
      /* ignore */
    }
  }
  return 'remote'
}

export function shouldAuditUrl(input: string, origin = currentPageOrigin()): boolean {
  return classifyNetworkUrl(input, origin) === 'remote'
}

export function sanitizeNetworkUrl(input: string, origin = currentPageOrigin()): string {
  const raw = String(input || '').slice(0, MAX_URL_CHARS)
  let url: URL
  try {
    url = new URL(raw, origin || undefined)
  } catch {
    return raw
  }
  url.hash = ''
  const next = new URLSearchParams()
  url.searchParams.forEach((value, key) => {
    next.set(key, SENSITIVE_QUERY.test(key) ? '*' : value)
  })
  const qs = next.toString()
  url.search = qs ? `?${qs}` : ''
  return url.href.slice(0, MAX_URL_CHARS)
}
