/**
 * Always-on main-thread watch. Starts at boot — not after the first tab tap —
 * so a freeze that delays the click handler is still recorded.
 *
 * Console: `[pocket:main]` for every named task that crosses the log floor.
 * Ring + localStorage: last ~48 rows (survives navigating to 运行记录).
 * Journal: only jank ≥ JOURNAL_MS so upload has a pending row.
 */
import { recordIssue } from './issueJournal.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import {
  bindHostWorkMainSink,
  peekHostWork,
} from './hostWork.ts'

export type HostMainTaskKind =
  | 'longtask'
  | 'event'
  | 'input'
  | 'idle'
  | 'paint'
  | 'work'
  | 'lane'
  | 'boot'
  | 'resume'
  | 'bridge'

export type HostMainTaskRow = {
  kind: HostMainTaskKind
  name: string
  at: number
  waitMs?: number
  runMs?: number
  data?: Record<string, unknown>
}

export type HostInputNote = {
  name: string
  at: number
  data?: Record<string, unknown>
}

export const HOST_MAIN_RING_MAX = 48
export const HOST_MAIN_LOG_MS = 16
export const HOST_MAIN_JOURNAL_MS = 400
export const HOST_MAIN_STORAGE_KEY = 'sepzok.diagnostics.mainThread.v1'

type LaneSnap = () => Record<string, number>
type PagePerfSink = (mark: string, data?: Record<string, unknown>) => void

const ring: HostMainTaskRow[] = []
let pendingInput: HostInputNote | null = null
let watchInstalled = false
let observers: PerformanceObserver[] = []
let unbindInput: (() => void) | null = null
let unbindLife: (() => void) | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null
let lastJournalAt = 0
let getLane: LaneSnap | null = null
let pagePerfSink: PagePerfSink | null = null
let seq = 0

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

function wallMs(): number {
  return Date.now()
}

function compactData(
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

function jankBucket(ms: number): string {
  if (ms >= 4000) return '4s+'
  if (ms >= 2000) return '2s+'
  if (ms >= 1000) return '1s+'
  if (ms >= 400) return '400ms+'
  return '200ms+'
}

function publishWindow(): void {
  try {
    ;(
      window as Window & { __sepzokMainThread?: unknown }
    ).__sepzokMainThread = {
      ring: ring.slice(),
      pendingInput,
      last: ring.at(-1) ?? null,
    }
  } catch {
    /* window missing in tests */
  }
}

function persistRing(): void {
  if (typeof localStorage === 'undefined') return
  try {
    hostStorageSet(
      HOST_MAIN_STORAGE_KEY,
      JSON.stringify({
        v: 1,
        at: wallMs(),
        ring: ring.slice(-HOST_MAIN_RING_MAX),
      }),
    )
  } catch {
    /* quota */
  }
}

function schedulePersist(): void {
  if (persistTimer != null) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    persistRing()
  }, 800)
}

function loadPersistedRing(): void {
  if (typeof localStorage === 'undefined') return
  if (ring.length) return
  try {
    const raw = hostStorageGet(HOST_MAIN_STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as { v?: number; ring?: HostMainTaskRow[] }
    if (parsed?.v !== 1 || !Array.isArray(parsed.ring)) return
    for (const row of parsed.ring) {
      if (!row || typeof row.name !== 'string' || typeof row.kind !== 'string') {
        continue
      }
      ring.push({
        kind: row.kind as HostMainTaskKind,
        name: String(row.name).slice(0, 80),
        at: Number(row.at) || wallMs(),
        waitMs: Number.isFinite(row.waitMs) ? row.waitMs : undefined,
        runMs: Number.isFinite(row.runMs) ? row.runMs : undefined,
        data: compactData(row.data),
      })
    }
  } catch {
    /* ignore */
  }
}

function jankMs(row: HostMainTaskRow): number {
  if (
    row.kind === 'idle' ||
    row.kind === 'paint' ||
    row.kind === 'work' ||
    row.kind === 'resume'
  ) {
    return row.runMs ?? 0
  }
  if (row.kind === 'event' || row.kind === 'input') {
    return Math.max(row.waitMs ?? 0, row.runMs ?? 0)
  }
  return Math.max(row.runMs ?? 0, row.waitMs ?? 0)
}

function maybeJournal(row: HostMainTaskRow): void {
  const ms = jankMs(row)
  if (ms < HOST_MAIN_JOURNAL_MS) return
  const now = wallMs()
  if (now - lastJournalAt < 1500 && ms < 2000) return
  lastJournalAt = now
  try {
    recordIssue({
      kind: 'host',
      level: ms >= 2000 ? 'warning' : 'info',
      message: `host_jank ${row.kind} ${row.name} ${jankBucket(ms)}`,
      formatted: JSON.stringify({
        kind: row.kind,
        name: row.name,
        waitMs: row.waitMs,
        runMs: row.runMs,
        data: row.data,
        at: row.at,
      }).slice(0, 2000),
      tags: ['perf', 'jank', row.kind],
    })
  } catch {
    /* journal must not break UI */
  }
}

function shouldKeep(row: HostMainTaskRow): boolean {
  const ms = Math.max(row.runMs ?? 0, row.waitMs ?? 0)
  if (row.kind === 'paint' || row.kind === 'work') return ms >= HOST_MAIN_LOG_MS
  if (row.kind === 'lane') return ms >= 50
  if (row.kind === 'event' || row.kind === 'longtask') return ms >= 50
  return true
}

export function bindHostUiLaneSnapshot(fn: LaneSnap): void {
  getLane = fn
}

export function bindHostPagePerfSink(fn: PagePerfSink | null): void {
  pagePerfSink = fn
}

export function isHostMainThreadWatchInstalled(): boolean {
  return watchInstalled
}

export function getHostMainThreadRing(): HostMainTaskRow[] {
  return ring.slice()
}

export function noteHostMainTask(input: {
  kind: HostMainTaskKind
  name: string
  waitMs?: number
  runMs?: number
  data?: Record<string, unknown>
}): HostMainTaskRow | null {
  const row: HostMainTaskRow = {
    kind: input.kind,
    name: (input.name || input.kind).slice(0, 80),
    at: wallMs(),
    waitMs:
      typeof input.waitMs === 'number' && Number.isFinite(input.waitMs)
        ? Math.round(input.waitMs)
        : undefined,
    runMs:
      typeof input.runMs === 'number' && Number.isFinite(input.runMs)
        ? Math.round(input.runMs)
        : undefined,
    data: compactData({
      ...input.data,
      ...(getLane ? getLane() : null),
    }),
  }
  if (!shouldKeep(row)) return null
  ring.push(row)
  if (ring.length > HOST_MAIN_RING_MAX) {
    ring.splice(0, ring.length - HOST_MAIN_RING_MAX)
  }
  const extra = [
    row.waitMs != null ? `wait=${row.waitMs}` : '',
    row.runMs != null ? `run=${row.runMs}` : '',
  ]
    .filter(Boolean)
    .join(' ')
  try {
    if (row.data) console.info(`[pocket:main] ${row.kind} ${row.name} ${extra}`, row.data)
    else console.info(`[pocket:main] ${row.kind} ${row.name} ${extra}`)
  } catch {
    /* console may be unavailable */
  }
  maybeJournal(row)
  schedulePersist()
  publishWindow()
  return row
}

export function noteHostInput(
  name: string,
  data?: Record<string, unknown>,
): HostInputNote {
  const note: HostInputNote = {
    name: name.slice(0, 40),
    at: nowMs(),
    data: compactData(data),
  }
  pendingInput = note
  noteHostMainTask({
    kind: 'input',
    name: note.name,
    data: note.data,
  })
  return note
}

export function consumeHostInput(maxAgeMs = 2500): HostInputNote | null {
  const note = pendingInput
  pendingInput = null
  if (!note) return null
  if (nowMs() - note.at > maxAgeMs) return null
  return note
}

export function peekHostInput(): HostInputNote | null {
  return pendingInput
}

export async function measureHostMainTask<T>(
  name: string,
  fn: () => T | Promise<T>,
  kind: HostMainTaskKind = 'boot',
): Promise<T> {
  const t0 = nowMs()
  try {
    return await fn()
  } finally {
    noteHostMainTask({
      kind,
      name,
      runMs: nowMs() - t0,
    })
  }
}

function observeType(type: string, onEntry: (entry: PerformanceEntry) => void): void {
  if (typeof PerformanceObserver !== 'function') return
  try {
    const po = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) onEntry(entry)
    })
    po.observe({ type, buffered: true } as PerformanceObserverInit)
    observers.push(po)
  } catch {
    /* type unsupported */
  }
}

function onLongtask(entry: PerformanceEntry): void {
  const dur = entry.duration
  if (!Number.isFinite(dur) || dur < 50) return
  const hint = peekHostWork()
  noteHostMainTask({
    kind: 'longtask',
    name: entry.name || 'longtask',
    runMs: dur,
    data: {
      after: hint.last || undefined,
      work: hint.label || undefined,
    },
  })
  try {
    pagePerfSink?.('longtask', {
      dur,
      name: entry.name || entry.entryType,
      after: hint.last || undefined,
      work: hint.label || undefined,
    })
  } catch {
    /* sink must not break watch */
  }
}

function onTimedEvent(entry: PerformanceEntry): void {
  const timed = entry as PerformanceEntry & { processingStart?: number }
  const start = entry.startTime
  const processing = Number(timed.processingStart)
  const delay =
    Number.isFinite(processing) && Number.isFinite(start)
      ? processing - start
      : 0
  const dur = Number.isFinite(entry.duration) ? entry.duration : 0
  if (delay < 50 && dur < 50) return
  noteHostMainTask({
    kind: 'event',
    name: entry.name || 'event',
    waitMs: delay,
    runMs: dur,
  })
}

function bindTabPointer(): () => void {
  if (typeof window === 'undefined') return () => {}
  const onDown = (event: Event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const el = target.closest('[data-shell-tab]')
    if (!(el instanceof Element)) return
    const to = el.getAttribute('data-shell-tab') || 'tab'
    noteHostInput('tab', { to })
  }
  window.addEventListener('pointerdown', onDown, true)
  return () => window.removeEventListener('pointerdown', onDown, true)
}

function bindLifecycle(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => {}
  }
  let hiddenAt = 0
  const onVis = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = wallMs()
      noteHostMainTask({ kind: 'resume', name: 'hidden' })
      persistRing()
      return
    }
    const hiddenMs = hiddenAt > 0 ? wallMs() - hiddenAt : 0
    noteHostMainTask({
      kind: 'resume',
      name: 'visible',
      waitMs: hiddenMs || undefined,
    })
  }
  const onPageShow = (event: Event) => {
    const persisted = Boolean((event as PageTransitionEvent).persisted)
    noteHostMainTask({
      kind: persisted ? 'resume' : 'boot',
      name: persisted ? 'pageshow_persisted' : 'pageshow',
    })
  }
  const onHide = () => persistRing()
  document.addEventListener('visibilitychange', onVis)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('pagehide', onHide)
  return () => {
    document.removeEventListener('visibilitychange', onVis)
    window.removeEventListener('pageshow', onPageShow)
    window.removeEventListener('pagehide', onHide)
  }
}

/** Call once from main.tsx before waiting on the native bridge. */
export function installHostMainThreadWatch(): void {
  if (watchInstalled) return
  watchInstalled = true
  seq += 1
  loadPersistedRing()
  observeType('longtask', onLongtask)
  observeType('event', onTimedEvent)
  observeType('first-input', onTimedEvent)
  unbindInput = bindTabPointer()
  unbindLife = bindLifecycle()
  bindHostWorkMainSink((name, runMs, data) => {
    noteHostMainTask({
      kind: 'work',
      name,
      runMs,
      data,
    })
  })
  noteHostMainTask({
    kind: 'boot',
    name: 'watch_start',
    data: { seq },
  })
  publishWindow()
}

/** Test hook. */
export function __resetHostMainThreadForTests(): void {
  for (const po of observers) {
    try {
      po.disconnect()
    } catch {
      /* ignore */
    }
  }
  observers = []
  unbindInput?.()
  unbindInput = null
  unbindLife?.()
  unbindLife = null
  if (persistTimer != null) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  ring.length = 0
  pendingInput = null
  watchInstalled = false
  lastJournalAt = 0
  pagePerfSink = null
  bindHostWorkMainSink(null)
  seq = 0
}
