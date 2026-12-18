export const FEEDBACK_DIAGNOSTIC_CHARSET =
  '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

export const FEEDBACK_DIAGNOSTIC_PREFIX = 'SZ'

export const FEEDBACK_DIAGNOSTIC_RANDOM_LEN = 15
export const FEEDBACK_DIAGNOSTIC_BODY_LEN = 16
export const FEEDBACK_DIAGNOSTIC_GROUP = 4

export interface FeedbackDiagnosticCodeIssue {
  body: string
  formatted: string
  issuedAt: number
}

function charIndex(ch: string): number {
  return FEEDBACK_DIAGNOSTIC_CHARSET.indexOf(ch)
}

export function feedbackDiagnosticChecksumChar(partial15: string): string | null {
  let sum = 0
  for (let i = 0; i < FEEDBACK_DIAGNOSTIC_RANDOM_LEN; i += 1) {
    const idx = charIndex(partial15[i]!)
    if (idx < 0) return null
    sum = (sum + idx) % FEEDBACK_DIAGNOSTIC_CHARSET.length
  }
  return FEEDBACK_DIAGNOSTIC_CHARSET[sum]!
}

export function feedbackDiagnosticBodyValid(body: string): boolean {
  if (body.length !== FEEDBACK_DIAGNOSTIC_BODY_LEN) return false
  for (let i = 0; i < body.length; i += 1) {
    if (charIndex(body[i]!) < 0) return false
  }
  const expected = feedbackDiagnosticChecksumChar(
    body.slice(0, FEEDBACK_DIAGNOSTIC_RANDOM_LEN),
  )
  return expected != null && body[FEEDBACK_DIAGNOSTIC_RANDOM_LEN] === expected
}

export function feedbackDiagnosticNormalizeBody(raw: string): string | null {
  const upper = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '')
  if (upper.startsWith(FEEDBACK_DIAGNOSTIC_PREFIX)) {
    const rest = upper.slice(FEEDBACK_DIAGNOSTIC_PREFIX.length)
    return rest.length === FEEDBACK_DIAGNOSTIC_BODY_LEN ? rest : null
  }
  return upper.length === FEEDBACK_DIAGNOSTIC_BODY_LEN ? upper : null
}

export function feedbackDiagnosticFormatCode(body: string): string {
  const parts: string[] = []
  for (let i = 0; i < FEEDBACK_DIAGNOSTIC_BODY_LEN; i += FEEDBACK_DIAGNOSTIC_GROUP) {
    parts.push(body.slice(i, i + FEEDBACK_DIAGNOSTIC_GROUP))
  }
  return `${FEEDBACK_DIAGNOSTIC_PREFIX}-${parts.join('-')}`
}

export function parseFeedbackDiagnosticCode(
  value: unknown,
): { ok: true; body: string; formatted: string } | { ok: false; code: string } {
  const body = feedbackDiagnosticNormalizeBody(String(value ?? ''))
  if (!body) return { ok: false, code: 'invalid_format' }
  if (!feedbackDiagnosticBodyValid(body)) {
    return { ok: false, code: 'invalid_checksum' }
  }
  return { ok: true, body, formatted: feedbackDiagnosticFormatCode(body) }
}

type SecureRandom = () => Uint8Array

function defaultSecureRandom(): Uint8Array {
  const out = new Uint8Array(32)
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('secure_random_unavailable')
  }
  crypto.getRandomValues(out)
  return out
}

export function generateFeedbackDiagnosticCode(
  random: SecureRandom = defaultSecureRandom,
): FeedbackDiagnosticCodeIssue {
  const chars: string[] = []
  const modulus = FEEDBACK_DIAGNOSTIC_CHARSET.length
  while (chars.length < FEEDBACK_DIAGNOSTIC_RANDOM_LEN) {
    const bytes = random()
    for (let i = 0; i < bytes.length && chars.length < FEEDBACK_DIAGNOSTIC_RANDOM_LEN; i += 1) {
      const byte = bytes[i]!
      const max = Math.floor(256 / modulus) * modulus
      if (byte >= max) continue
      chars.push(FEEDBACK_DIAGNOSTIC_CHARSET[byte % modulus]!)
    }
  }
  const partial = chars.join('')
  const check = feedbackDiagnosticChecksumChar(partial)
  if (!check) throw new Error('checksum_failed')
  const body = partial + check
  return {
    body,
    formatted: feedbackDiagnosticFormatCode(body),
    issuedAt: Date.now(),
  }
}