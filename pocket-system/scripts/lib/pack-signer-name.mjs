/** Signer identity for a user-packed player APK. Keep in sync with PackSignerName.kt. */

const BRAND = /随造|造格|sepzok|sepzap|zaoget|suizao/gi
const FALLBACK = '应用'
const MAX_BYTES = 64

export function packSignerCommonName(appName) {
  const stripped = String(appName || '')
    .replace(BRAND, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const raw = stripped || FALLBACK
  let out = ''
  for (const ch of raw) {
    const next = out + ch
    if (Buffer.byteLength(next, 'utf8') > MAX_BYTES) break
    out = next
  }
  return out.trim() || FALLBACK
}

export function claimsPublisher(subject) {
  return /随造|造格|sepzok|sepzap|zaoget|suizao/i.test(String(subject || ''))
}
