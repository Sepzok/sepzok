/** Mask a secret for UI status (never imply empty when a value exists). */
export function maskSecret(value: string | null | undefined): string {
  const s = String(value || '')
  if (!s) return ''
  if (s.length <= 8) return '••••'
  return `${s.slice(0, 3)}…${s.slice(-4)}`
}

export function secretFilledStatus(
  value: string | null | undefined,
): { filled: boolean; masked: string } {
  const trimmed = String(value || '').trim()
  return {
    filled: Boolean(trimmed),
    masked: trimmed ? maskSecret(trimmed) : '',
  }
}
