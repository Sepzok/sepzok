// Opt-in only for a separately launched development gateway, never the shared port.
export function devOrigin(value, port) {
  if (value === undefined) return null
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(value) ||
      new URL(value).origin !== value || !Number.isInteger(port) ||
      port < 1024 || port > 65535 || port === 18402) {
    throw new Error('Expected a dedicated gateway port and an exact loopback development origin')
  }
  return value
}

export function allowDevRequest(origin, req, res) {
  if (!origin || !req.headers.origin) return true
  if (req.headers.origin !== origin) {
    res.writeHead(403, { 'Cache-Control': 'no-store' })
    res.end()
    return false
  }
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  if (req.method !== 'OPTIONS') return true
  res.writeHead(204, {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Sepzok-Principal',
    'Cache-Control': 'no-store',
  })
  res.end()
  return false
}
