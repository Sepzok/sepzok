export function sanitizePrincipal(raw) {
  if (raw === 'agent') return 'agent'
  if (raw === 'host:settings') return 'host:settings'
  if (typeof raw === 'string' && raw.startsWith('app:')) {
    const id = raw.slice(4, 132)
    if (!id) return null
    return `app:${id}`
  }
  return null
}

/** Invoke / confirm / list-capabilities: principal MUST come from host header. */
export function requirePrincipalHeader(req) {
  const names = [
    'x-sepzok-principal',
    'x-sepzap-principal',
    'x-zaoget-principal',
    'x-pocket-principal',
  ]
  let raw
  for (const name of names) {
    raw = req.headers[name]
    if (raw != null && raw !== '') break
  }
  const value = Array.isArray(raw) ? raw[0] : raw
  return sanitizePrincipal(value)
}
