export const DISPLAY_CODE_RE = /^[a-z0-9]{8}$/
export const DISPLAY_QR_PREFIX = 'D:'

export function normalizeDisplayCode(raw: string): string | null {
  const value = String(raw || '').trim()
  if (!value) return null
  const fromQr = value.match(/^D:([A-Za-z0-9]{8})$/i)
  if (fromQr) {
    const code = fromQr[1].toLowerCase()
    return DISPLAY_CODE_RE.test(code) ? code : null
  }
  try {
    const url = new URL(value)
    const display = url.searchParams.get('display')
    if (display) return normalizeDisplayCode(display)
    const claim = url.pathname.match(/\/v1\/display\/claim\/([A-Za-z0-9]+)/i)
    if (claim) return normalizeDisplayCode(claim[1])
    const room = url.pathname.match(/\/v1\/display\/r\/([A-Za-z0-9]+)/i)
    if (room) return normalizeDisplayCode(room[1])
  } catch {
    /* not a URL */
  }
  const code = value.toLowerCase()
  return DISPLAY_CODE_RE.test(code) ? code : null
}

export function displayQrPayload(claimNonce: string): string {
  return `${DISPLAY_QR_PREFIX}${claimNonce.toLowerCase()}`
}

export type DisplayScanPayload =
  | { kind: 'display'; code: string }
  | { kind: 'unknown' }

/** Host 扫一扫：只认大屏码 / 客人页链接，其它码不暗中改走别的流程。 */
export function classifyDisplayScanPayload(raw: string): DisplayScanPayload {
  const code = normalizeDisplayCode(raw)
  return code ? { kind: 'display', code } : { kind: 'unknown' }
}
