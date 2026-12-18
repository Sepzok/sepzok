/**
 * Named main-thread slices so a 4s `longtask self` can be attributed.
 * Aggregates always; page/main sinks only fire when a slice is slow.
 */
export type HostWorkAgg = {
  n: number
  total: number
  max: number
}

export const HOST_WORK_MARK_MS = 16
export const HOST_WORK_MAIN_MS = 50

type PageSink = (mark: string, data?: Record<string, unknown>) => void
type MainSink = (
  name: string,
  runMs: number,
  data?: Record<string, unknown>,
) => void

const work: Record<string, HostWorkAgg> = {}
let lastName = ''
let pageSink: PageSink | null = null
let mainSink: MainSink | null = null

export function compactLoadData(
  data: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!data) return undefined
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    if (value == null) continue
    if (typeof value === 'string') {
      out[key] = value.slice(0, 80)
      continue
    }
    if (typeof value === 'boolean') {
      out[key] = value
      continue
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = Math.round(value * 10) / 10
    }
  }
  return Object.keys(out).length ? out : undefined
}

export function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

export function bindHostWorkPageSink(fn: PageSink | null): void {
  pageSink = fn
}

export function bindHostWorkMainSink(fn: MainSink | null): void {
  mainSink = fn
}

export function beginHostWorkWindow(): void {
  for (const key of Object.keys(work)) delete work[key]
  lastName = ''
}

export function resetHostWorkForTests(): void {
  beginHostWorkWindow()
  pageSink = null
  mainSink = null
}

export function formatHostWork(
  rows: Record<string, HostWorkAgg>,
  limit = 6,
): string {
  return Object.entries(rows)
    .filter(([, row]) => row.n > 0)
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, Math.max(1, limit))
    .map(([name, row]) => `${name}:${row.n}/${Math.round(row.total)}`)
    .join(',')
}

export function snapshotHostWork(): Record<string, HostWorkAgg> {
  const out: Record<string, HostWorkAgg> = {}
  for (const [key, row] of Object.entries(work)) {
    out[key] = {
      n: row.n,
      total: Math.round(row.total * 10) / 10,
      max: Math.round(row.max * 10) / 10,
    }
  }
  return out
}

export function peekHostWork(): {
  last: string
  work: Record<string, HostWorkAgg>
  label: string
} {
  const snap = snapshotHostWork()
  return {
    last: lastName,
    work: snap,
    label: formatHostWork(snap),
  }
}

export function addHostWork(name: string, durMs: number): HostWorkAgg {
  const key = (name || 'work').slice(0, 40)
  const dur = Number.isFinite(durMs) && durMs > 0 ? durMs : 0
  const cur = work[key] ?? { n: 0, total: 0, max: 0 }
  cur.n += 1
  cur.total += dur
  if (dur > cur.max) cur.max = dur
  work[key] = cur
  lastName = key
  return cur
}

export function noteHostWork(
  name: string,
  durMs: number,
  data?: Record<string, unknown>,
): HostWorkAgg {
  const agg = addHostWork(name, durMs)
  const payload: Record<string, unknown> = {
    ...data,
    dur: Math.round(durMs * 10) / 10,
    n: agg.n,
    total: Math.round(agg.total),
    max: Math.round(agg.max),
    work: formatHostWork(work, 4),
  }
  const key = (name || 'work').slice(0, 40)
  if (durMs >= HOST_WORK_MARK_MS) {
    try {
      pageSink?.(key, payload)
    } catch {
      /* sink must not break UI */
    }
  }
  if (durMs >= HOST_WORK_MAIN_MS) {
    try {
      mainSink?.(key, durMs, payload)
    } catch {
      /* sink must not break UI */
    }
  }
  return agg
}

export function measureHostWork<T>(
  name: string,
  fn: () => T,
  data?: Record<string, unknown>,
): T {
  const t0 = nowMs()
  try {
    return fn()
  } finally {
    noteHostWork(name, nowMs() - t0, data)
  }
}
