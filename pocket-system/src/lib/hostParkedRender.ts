/**
 * Counts React commits of parked (inactive) host surfaces.
 * host-nav-jank / probes assert these stay flat across navigate / send.
 */

const counts: Record<string, number> = Object.create(null) as Record<
  string,
  number
>

export function noteParkedHostRender(surface: string): void {
  const key = String(surface || '').trim() || 'unknown'
  counts[key] = (counts[key] ?? 0) + 1
}

export function readParkedHostRenderCounts(): Record<string, number> {
  return { ...counts }
}

export function resetParkedHostRenderCounts(): void {
  for (const key of Object.keys(counts)) delete counts[key]
}

export function parkedHostRenderDelta(
  before: Record<string, number>,
  after: Record<string, number>,
): Record<string, number> {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  const out: Record<string, number> = {}
  for (const key of keys) {
    const d = (after[key] ?? 0) - (before[key] ?? 0)
    if (d !== 0) out[key] = d
  }
  return out
}
