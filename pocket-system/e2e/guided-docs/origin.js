// @ts-check

const DEFAULT_ORIGIN = 'http://127.0.0.1:5173'

/**
 * @param {{ origin?: unknown }} [input]
 * @returns {string}
 */
function resolveOrigin(input = {}) {
  const raw = Object.prototype.hasOwnProperty.call(input, 'origin')
    ? input.origin
    : process.env.POCKET_E2E_ORIGIN
  if (raw == null || raw === '') return DEFAULT_ORIGIN
  const origin = String(raw).trim()
  if (!/^https?:\/\//i.test(origin)) {
    throw new Error(`POCKET_E2E_ORIGIN must be an absolute URL, got ${JSON.stringify(raw)}`)
  }
  let url
  try {
    url = new URL(origin)
  } catch {
    throw new Error(`POCKET_E2E_ORIGIN must be an absolute URL, got ${JSON.stringify(raw)}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`POCKET_E2E_ORIGIN must be http(s), got ${url.protocol}`)
  }
  return url.origin
}

module.exports = {
  DEFAULT_ORIGIN,
  resolveOrigin,
}
