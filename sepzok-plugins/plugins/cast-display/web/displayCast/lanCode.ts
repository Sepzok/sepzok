/**
 * Display-cast LAN digit codes: encode / decode private IPv4.
 * Not a room/session id — the digits recover the peer's LAN address.
 *
 * Similar (same problem class — shared encoding → peer recovers LAN IP,
 * then connects; no prior 1:1 link):
 * - ahoy / Hook (npm `ahoy`, historically Hook): maps 192.168 / 10 / 172
 *   private IPv4 to a short letter passcode; peer decodes to IP and hits a
 *   fixed port. Same idea; different alphabet and length rules. Here: digits,
 *   6 vs 8 by prefix codebook, display port `DISPLAY_LAN_PORT`.
 */

/** Fixed LAN port so the digit code does not carry a port. */
export const DISPLAY_LAN_PORT = 8765
export const DISPLAY_LAN_PATH = '/display'

/** First digit 0–7 selects a /16. 8/9 start an 8-digit code. */
export const DISPLAY_LAN_SIX_PREFIXES = [
  '192.168',
  '10.0',
  '10.1',
  '172.16',
  '10.10',
  '172.17',
  '10.20',
  '172.20',
] as const

const EIGHT_SPAN = 10_000_000
const TEN_TOTAL = 256 * 256 * 256
const TEN_REMAIN = TEN_TOTAL - EIGHT_SPAN
const C172_SPAN = 16 * 256 * 256

function parseIpv4(ip: string): [number, number, number, number] | null {
  const parts = String(ip || '').trim().split('.')
  if (parts.length !== 4) return null
  const octs = parts.map((p) => Number(p))
  if (octs.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null
  return [octs[0], octs[1], octs[2], octs[3]]
}

function intToIp(n: number): string {
  const x = n >>> 0
  return `${(x >>> 24) & 255}.${(x >>> 16) & 255}.${(x >>> 8) & 255}.${x & 255}`
}

function ipToInt(a: number, b: number, c: number, d: number): number {
  return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0
}

export function expectedDisplayLanCodeLength(
  raw: string,
): 6 | 8 | null {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return null
  const first = digits[0]
  if (first >= '0' && first <= '7') return 6
  if (first === '8' || first === '9') return 8
  return null
}

export function formatDisplayLanCode(code: string): string {
  const digits = String(code || '').replace(/\D/g, '')
  if (digits.length === 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`
  if (digits.length === 8) return `${digits.slice(0, 4)} ${digits.slice(4)}`
  return digits
}

export function encodeDisplayLanCode(ip: string): string | null {
  const o = parseIpv4(ip)
  if (!o) return null
  const idx = DISPLAY_LAN_SIX_PREFIXES.indexOf(
    `${o[0]}.${o[1]}` as (typeof DISPLAY_LAN_SIX_PREFIXES)[number],
  )
  if (idx >= 0) {
    const packed = o[2] * 256 + o[3]
    return `${idx}${String(packed).padStart(5, '0')}`
  }
  if (o[0] === 10) {
    const off = ipToInt(0, o[1], o[2], o[3])
    if (off < EIGHT_SPAN) return `8${String(off).padStart(7, '0')}`
    return `9${String(off - EIGHT_SPAN).padStart(7, '0')}`
  }
  if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) {
    const off = ((o[1] - 16) << 16) | (o[2] << 8) | o[3]
    return `9${String(TEN_REMAIN + off).padStart(7, '0')}`
  }
  return null
}

export function encodeDisplayLanCodeFromUrl(url: string): string | null {
  try {
    return encodeDisplayLanCode(new URL(url).hostname)
  } catch {
    return null
  }
}

export function decodeDisplayLanCode(
  raw: string,
): { host: string; port: number } | null {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return null
  const first = digits[0]
  if (first >= '0' && first <= '7') {
    if (digits.length !== 6) return null
    const packed = Number(digits.slice(1))
    if (!Number.isInteger(packed) || packed < 0 || packed > 65535) return null
    const prefix = DISPLAY_LAN_SIX_PREFIXES[Number(first)]
    if (!prefix) return null
    const [a, b] = prefix.split('.').map(Number)
    return {
      host: `${a}.${b}.${Math.floor(packed / 256)}.${packed % 256}`,
      port: DISPLAY_LAN_PORT,
    }
  }
  if ((first === '8' || first === '9') && digits.length === 8) {
    const n = Number(digits.slice(1))
    if (!Number.isInteger(n) || n < 0 || n > 9_999_999) return null
    if (first === '8') {
      return { host: intToIp(ipToInt(10, 0, 0, 0) + n), port: DISPLAY_LAN_PORT }
    }
    if (n < TEN_REMAIN) {
      return {
        host: intToIp(ipToInt(10, 0, 0, 0) + EIGHT_SPAN + n),
        port: DISPLAY_LAN_PORT,
      }
    }
    const off = n - TEN_REMAIN
    if (off >= C172_SPAN) return null
    return {
      host: intToIp(ipToInt(172, 16, 0, 0) + off),
      port: DISPLAY_LAN_PORT,
    }
  }
  return null
}

export function displayLanHref(host: string, port = DISPLAY_LAN_PORT): string {
  return `http://${host}:${port}${DISPLAY_LAN_PATH}`
}
