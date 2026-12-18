/**
 * Bottom-bar page-switch timeline for perf debugging.
 *
 * Always console.info `[pocket:perf]` (adb logcat / remote debug).
 * HUD / shell ring only get the start + summary so 40-slot ring is not flooded.
 * CDP: `window.__sepzokPagePerf`.
 */
import {
  bindHostPagePerfSink,
  consumeHostInput,
  isHostMainThreadWatchInstalled,
  noteHostMainTask,
} from './hostMainThread.ts'
import {
  addHostWork,
  beginHostWorkWindow,
  bindHostWorkPageSink,
  formatHostWork,
  peekHostWork,
  resetHostWorkForTests,
  snapshotHostWork,
  type HostWorkAgg,
} from './hostWork.ts'
import { noteHostLoad } from './hostLoadTrace.ts'
import { recordIssue } from './issueJournal.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import {
  hostRuntimeProbe,
  reportShellDebug,
} from './shellDebug.ts'

export type HostPagePerfVia =
  | 'tab'
  | 'swipe'
  | 'orbit'
  | 'navigate'
  | 'peek'
  | 'boot'
  | 'resume'

export type HostPagePerfMarkRow = {
  mark: string
  at: number
  ms: number
  data?: Record<string, unknown>
}

export type HostPagePerfSession = {
  id: string
  via: HostPagePerfVia
  from: string
  to: string
  view?: string
  started: number
  marks: HostPagePerfMarkRow[]
}

export type HostPagePerfSummary = {
  id: string
  via: HostPagePerfVia
  from: string
  to: string
  view?: string
  totalMs: number
  inputDelay?: number
  marks: Record<string, number>
  longtasks: { ms: number; name: string; after?: string; work?: string }[]
  work?: Record<string, HostWorkAgg>
  workLabel?: string
  probe: Record<string, number>
}

const MERGE_MS = 80
const SESSION_MS = 2800
const RING_MAX = 12
const PAGE_PERF_STORAGE_KEY = 'sepzok.diagnostics.pagePerf.v1'
const JANK_TOTAL_MS = 800
const JANK_INPUT_MS = 400
const JANK_LONGTASK_MS = 400

let lifecycleInstalled = false
let hiddenAt = 0
const LOOSE_MARKS = new Set([
  'peek_start',
  'peek_mount',
  'peek_settle',
  'peek_idle',
])

let seq = 0
let current: HostPagePerfSession | null = null
let endTimer: ReturnType<typeof setTimeout> | null = null
let observer: PerformanceObserver | null = null
let summarized = false
const WORK_CONSOLE_GAP_MS = 1000
const lastWorkConsoleAt = new Map<string, number>()

const ring: HostPagePerfSummary[] = []

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

function nextId(): string {
  seq += 1
  return `p${seq}`
}

function compactData(
  data: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!data) return undefined
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    if (value == null) continue
    if (typeof value === 'string') {
      out[key] = value.slice(0, 120)
      continue
    }
    if (
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      out[key] = typeof value === 'number' && Number.isFinite(value)
        ? Math.round(value * 10) / 10
        : value
      continue
    }
  }
  return Object.keys(out).length ? out : undefined
}

function isHostWorkMark(
  name: string,
  data?: Record<string, unknown>,
): boolean {
  return (
    typeof data?.n === 'number' &&
    typeof data?.dur === 'number' &&
    (name === 'home_list' ||
      name === 'library_shelf' ||
      name.endsWith('_view') ||
      name.endsWith('_panel'))
  )
}

function shouldLogWorkMark(name: string): boolean {
  const now = nowMs()
  const prev = lastWorkConsoleAt.get(name)
  if (prev != null && now - prev < WORK_CONSOLE_GAP_MS) return false
  lastWorkConsoleAt.set(name, now)
  return true
}

function logLine(
  kind: string,
  extra: string,
  data?: Record<string, unknown>,
): void {
  const payload = compactData(data)
  try {
    if (payload) console.info(`[pocket:perf] ${kind} ${extra}`, payload)
    else console.info(`[pocket:perf] ${kind} ${extra}`)
  } catch {
    /* console may be unavailable */
  }
}

function publishWindow(): void {
  try {
    ;(
      window as Window & { __sepzokPagePerf?: unknown }
    ).__sepzokPagePerf = {
      current,
      last: ring.at(-1) ?? null,
      ring: ring.slice(),
    }
  } catch {
    /* window missing in tests */
  }
}

function stopObserver(): void {
  if (!observer) return
  try {
    observer.disconnect()
  } catch {
    /* ignore */
  }
  observer = null
}

function startObserver(): void {
  stopObserver()
  if (isHostMainThreadWatchInstalled()) return
  if (typeof PerformanceObserver !== 'function') return
  try {
    const po = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const dur = entry.duration
        if (!Number.isFinite(dur) || dur < 50) continue
        markHostPagePerf('longtask', {
          dur,
          name: entry.name || entry.entryType,
        })
      }
    })
    po.observe({ type: 'longtask', buffered: false } as PerformanceObserverInit)
    observer = po
  } catch {
    observer = null
  }
}

function persistPagePerfRing(): void {
  if (typeof localStorage === 'undefined') return
  try {
    hostStorageSet(
      PAGE_PERF_STORAGE_KEY,
      JSON.stringify({ v: 1, ring: ring.slice(-RING_MAX) }),
    )
  } catch {
    /* quota */
  }
}

function loadPagePerfRing(): void {
  if (typeof localStorage === 'undefined') return
  if (ring.length) return
  try {
    const raw = hostStorageGet(PAGE_PERF_STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as { v?: number; ring?: HostPagePerfSummary[] }
    if (parsed?.v !== 1 || !Array.isArray(parsed.ring)) return
    for (const row of parsed.ring) {
      if (!row || typeof row.id !== 'string') continue
      ring.push(row)
    }
  } catch {
    /* ignore */
  }
}

function journalJankySummary(summary: HostPagePerfSummary): void {
  const longtaskMs = summary.longtasks.reduce((sum, row) => sum + row.ms, 0)
  const inputDelay = summary.inputDelay ?? 0
  const lifecycle = summary.via === 'boot' || summary.via === 'resume'
  if (lifecycle) {
    if (longtaskMs < JANK_LONGTASK_MS && inputDelay < JANK_INPUT_MS) return
  } else if (
    summary.totalMs < JANK_TOTAL_MS &&
    longtaskMs < JANK_LONGTASK_MS &&
    inputDelay < JANK_INPUT_MS
  ) {
    return
  }
  const worst = Math.max(summary.totalMs, longtaskMs, inputDelay)
  const bucket =
    worst >= 4000 ? '4s+' : worst >= 2000 ? '2s+' : worst >= 1000 ? '1s+' : '400ms+'
  try {
    recordIssue({
      kind: 'host',
      level: worst >= 2000 ? 'warning' : 'info',
      message: `host_jank page ${summary.via} ${summary.from}→${summary.to} ${bucket}`,
      formatted: JSON.stringify({
        id: summary.id,
        via: summary.via,
        from: summary.from,
        to: summary.to,
        view: summary.view,
        totalMs: summary.totalMs,
        inputDelay: summary.inputDelay,
        longtasks: summary.longtasks.length,
        longtaskMs,
        marks: summary.marks,
        work: summary.work,
        workLabel: summary.workLabel,
        after: summary.longtasks[0]?.after,
      }).slice(0, 2000),
      tags: ['perf', 'jank', 'page', summary.via],
    })
  } catch {
    /* journal must not break UI */
  }
}

function marksMap(session: HostPagePerfSession): Record<string, number> {
  const out: Record<string, number> = {}
  for (const row of session.marks) {
    const prev = out[row.mark]
    if (prev == null || row.ms > prev) out[row.mark] = Math.round(row.ms)
  }
  return out
}

function longtasksOf(
  session: HostPagePerfSession,
): { ms: number; name: string; after?: string; work?: string }[] {
  const rows: { ms: number; name: string; after?: string; work?: string }[] = []
  for (const row of session.marks) {
    if (row.mark !== 'longtask') continue
    const ms = Number(row.data?.dur)
    rows.push({
      ms: Number.isFinite(ms) ? Math.round(ms) : Math.round(row.ms),
      name: typeof row.data?.name === 'string' ? row.data.name : 'longtask',
      after: typeof row.data?.after === 'string' ? row.data.after : undefined,
      work: typeof row.data?.work === 'string' ? row.data.work : undefined,
    })
  }
  return rows
}

function buildSummary(session: HostPagePerfSession): HostPagePerfSummary {
  const marks = marksMap(session)
  const work = snapshotHostWork()
  return {
    id: session.id,
    via: session.via,
    from: session.from,
    to: session.to,
    view: session.view,
    totalMs: Math.round(nowMs() - session.started),
    inputDelay:
      typeof marks.input_delay === 'number' ? marks.input_delay : undefined,
    marks,
    longtasks: longtasksOf(session),
    work,
    workLabel: formatHostWork(work),
    probe: hostRuntimeProbe(),
  }
}

function emitSummary(session: HostPagePerfSession, reason: string): void {
  if (summarized && reason === 'frame2') return
  summarized = true
  const summary = buildSummary(session)
  ring.push(summary)
  if (ring.length > RING_MAX) ring.splice(0, ring.length - RING_MAX)
  logLine(
    session.id,
    `summary +${summary.totalMs}ms ${session.from}→${session.to} via=${session.via} ${reason}`,
    {
      ...summary.marks,
      longtasks: summary.longtasks.length,
      longtaskMs: summary.longtasks.reduce((sum, row) => sum + row.ms, 0),
      inputDelay: summary.inputDelay,
      work: summary.workLabel,
      usedMB: summary.probe.usedMB,
      pssMB: summary.probe.pssMB,
    },
  )
  reportShellDebug({
    phase: 'tab_painted',
    persist: false,
    message: `${session.from}→${session.to}`,
    data: {
      id: session.id,
      via: session.via,
      view: session.view,
      totalMs: summary.totalMs,
      inputDelay: summary.inputDelay,
      reason,
      ...summary.marks,
      longtasks: summary.longtasks.length,
      work: summary.workLabel,
      usedMB: summary.probe.usedMB,
      pssMB: summary.probe.pssMB,
    },
  })
  journalJankySummary(summary)
  noteHostLoad('page', summary.totalMs, {
    via: session.via,
    from: session.from,
    to: session.to,
    work: summary.workLabel,
    longtaskMs: summary.longtasks.reduce((sum, row) => sum + row.ms, 0),
  })
  persistPagePerfRing()
  publishWindow()
}

function clearEndTimer(): void {
  if (endTimer == null) return
  clearTimeout(endTimer)
  endTimer = null
}

function scheduleEnd(session: HostPagePerfSession): void {
  clearEndTimer()
  endTimer = setTimeout(() => {
    endTimer = null
    if (current !== session) return
    emitSummary(session, 'timeout')
    stopObserver()
    current = null
    publishWindow()
  }, SESSION_MS)
}

export function beginHostPagePerf(input: {
  via: HostPagePerfVia
  from?: string | null
  to: string
  view?: string
}): string {
  const from = (input.from || '').trim() || '?'
  const to = input.to.trim() || 'unknown'
  const started = nowMs()
  if (
    current &&
    started - current.started < MERGE_MS &&
    current.to === to
  ) {
    if (input.via === 'swipe' || input.via === 'orbit') current.via = input.via
    if (input.view && !current.view) current.view = input.view
    markHostPagePerf('begin_merge', { via: input.via, from })
    return current.id
  }
  if (current) {
    emitSummary(current, 'supersede')
    stopObserver()
  }
  summarized = false
  beginHostWorkWindow()
  const session: HostPagePerfSession = {
    id: nextId(),
    via: input.via,
    from,
    to,
    view: input.view,
    started,
    marks: [],
  }
  current = session
  startObserver()
  scheduleEnd(session)
  const inputNote =
    input.via === 'boot' || input.via === 'resume'
      ? null
      : consumeHostInput()
  if (inputNote) {
    markHostPagePerf('input_delay', {
      name: inputNote.name,
      delay: nowMs() - inputNote.at,
      to: inputNote.data?.to,
    })
  }
  logLine(session.id, `begin ${from}→${to} via=${input.via}`, {
    view: input.view,
  })
  reportShellDebug({
    phase: 'tab_switch',
    persist: false,
    message: `${from}→${to}`,
    data: {
      id: session.id,
      via: input.via,
      view: input.view,
    },
  })
  publishWindow()
  return session.id
}

export function markHostPagePerf(
  mark: string,
  data?: Record<string, unknown>,
): void {
  const name = mark.trim() || 'mark'
  const session = current
  if (!session) {
    if (LOOSE_MARKS.has(name)) {
      logLine('loose', name, data)
    }
    return
  }
  const ms = nowMs() - session.started
  const hint = name === 'longtask' ? peekHostWork() : null
  const row: HostPagePerfMarkRow = {
    mark: name,
    at: nowMs(),
    ms,
    data: compactData({
      ...data,
      ...(hint
        ? {
            after: hint.last || undefined,
            work: hint.label || undefined,
          }
        : null),
    }),
  }
  session.marks.push(row)
  if (session.marks.length > 80) session.marks.splice(0, session.marks.length - 80)
  if (!isHostWorkMark(name, data) || shouldLogWorkMark(name)) {
    logLine(session.id, `+${Math.round(ms)}ms ${name}`, row.data)
  }
  if (name === 'frame2' && !summarized) {
    emitSummary(session, 'frame2')
    clearEndTimer()
    stopObserver()
    current = null
  }
  publishWindow()
}

export function measureHostPagePerf<T>(
  mark: string,
  fn: () => T,
  data?: Record<string, unknown>,
): T {
  const t0 = nowMs()
  try {
    return fn()
  } finally {
    const dur = nowMs() - t0
    addHostWork(mark, dur)
    markHostPagePerf(mark, { ...data, dur })
  }
}

export function endHostPagePerf(reason = 'end'): void {
  const session = current
  if (!session) return
  clearEndTimer()
  emitSummary(session, reason)
  stopObserver()
  current = null
  publishWindow()
}

export function currentHostPagePerf(): HostPagePerfSession | null {
  return current
}

export function getHostPagePerfRing(): HostPagePerfSummary[] {
  return ring.slice()
}

/** Boot + resume sessions so cold-start / 回前台 jank is not wait-for-tap. */
export function installHostPagePerfWatch(): void {
  if (lifecycleInstalled) return
  lifecycleInstalled = true
  loadPagePerfRing()
  bindHostPagePerfSink((mark, data) => markHostPagePerf(mark, data))
  bindHostWorkPageSink((mark, data) => markHostPagePerf(mark, data))
  beginHostPagePerf({ via: 'boot', from: 'launch', to: 'app' })
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  const onVis = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now()
      markHostPagePerf('hidden')
      persistPagePerfRing()
      return
    }
    const hiddenMs = hiddenAt > 0 ? Date.now() - hiddenAt : 0
    if (hiddenMs >= 800) {
      beginHostPagePerf({
        via: 'resume',
        from: 'hidden',
        to: 'app',
        view: 'resume',
      })
    }
    markHostPagePerf('visible', { hiddenMs })
    noteHostMainTask({
      kind: 'resume',
      name: 'page_visible',
      waitMs: hiddenMs || undefined,
    })
  }
  const onPageShow = (event: Event) => {
    if (!(event as PageTransitionEvent).persisted) return
    beginHostPagePerf({
      via: 'resume',
      from: 'bfcache',
      to: 'app',
      view: 'resume',
    })
  }
  document.addEventListener('visibilitychange', onVis)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('pagehide', persistPagePerfRing)
}

/** Test hook. */
export function __resetHostPagePerfForTests(): void {
  clearEndTimer()
  stopObserver()
  current = null
  summarized = false
  seq = 0
  ring.length = 0
  lifecycleInstalled = false
  hiddenAt = 0
  lastWorkConsoleAt.clear()
  bindHostPagePerfSink(null)
  bindHostWorkPageSink(null)
  resetHostWorkForTests()
}
