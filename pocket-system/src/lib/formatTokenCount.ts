const UNITS = [
  { div: 1_000_000_000, suffix: 'B' },
  { div: 1_000_000, suffix: 'M' },
  { div: 1_000, suffix: 'K' },
] as const

/** Compact token counts for UI: 500, 12K, 1.2M, 3B. */
export function formatTokenCount(n: number): string {
  if (!Number.isFinite(n)) return '?'
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  for (let i = 0; i < UNITS.length; i++) {
    const { div, suffix } = UNITS[i]
    const smaller = UNITS[i + 1]
    const overflow = smaller
      ? roundedDisplay(abs / smaller.div) >= 1000
      : roundedDisplay(abs) >= 1000
    if (abs >= div || overflow) {
      return `${sign}${formatScaled(abs / div)}${suffix}`
    }
  }
  return `${sign}${abs}`
}

export function formatTokenQuota(used: number, limit: number): string {
  return `${formatTokenCount(used)} / ${formatTokenCount(limit)}`
}

/** Calendar date for the next quota reset instant. */
export function formatQuotaResetDate(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—'
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString()
}

function roundedDisplay(v: number): number {
  return Number(v >= 10 ? v.toFixed(0) : v.toFixed(1))
}

function formatScaled(v: number): string {
  const text = v >= 10 ? v.toFixed(0) : v.toFixed(1)
  return text.replace(/\.0$/, '')
}
