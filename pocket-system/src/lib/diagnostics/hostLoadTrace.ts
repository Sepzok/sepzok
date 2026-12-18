/**
 * Ordered boot/load pipeline. Survives the 24-slot main-thread ring
 * so a diagnostic pack can show the whole launch, not just the last tap.
 */
import { compactLoadData, nowMs } from './hostWork.ts'
import { hostStorageSet } from '../hostStorage.ts'

export type HostLoadStep = {
  name: string
  t: number
  wall: number
  dur?: number
  data?: Record<string, unknown>
}

export const HOST_LOAD_TRACE_MAX = 64
export const HOST_LOAD_STORAGE_KEY = 'sepzok.diagnostics.loadTrace.v1'
export const HOST_LOAD_WATCH_WINDOW_MS = 25_000
export const HOST_LOAD_WATCH_TICK_MS = 250
export const HOST_LOAD_WATCH_LATE_MS = 400
export const HOST_LOAD_WATCH_LATE_MAX = 8
export const HOST_LOAD_GAP_MS = 800
export const HOST_LOAD_LANE_NOTE_MS = 50

const steps: HostLoadStep[] = []
let persistTimer: ReturnType<typeof setTimeout> | null = null
let loaded = false
let watchTimer: ReturnType<typeof setTimeout> | null = null
let watchUntil = 0
let watchLast = 0
let watchLateCount = 0
const laneNoted = new Set<string>()

function wallMs(): number {
  return Date.now()
}

function persist(): void {
  if (typeof localStorage === 'undefined') return
  try {
    hostStorageSet(
      HOST_LOAD_STORAGE_KEY,
      JSON.stringify({ v: 1, steps: steps.slice(-HOST_LOAD_TRACE_MAX) }),
    )
  } catch {
    /* quota */
  }
}

function schedulePersist(): void {
  if (persistTimer != null) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    persist()
  }, 400)
}

function loadPersisted(): void {
  if (loaded) return
  loaded = true
  // Prior launches stay on disk for optional tooling, but must not merge into
  // the live ring: `t` is page-relative and mixed boots break dock→lists_ready.
}

export function getHostLoadTrace(): HostLoadStep[] {
  loadPersisted()
  return steps.slice()
}

export function shouldNoteLoadGap(input: {
  prevName: string
  prevT: number
  nextName: string
  nextT: number
  watchUntil: number
  gapMs?: number
}): boolean {
  if (input.nextName === 'watch_late' || input.nextName === 'unnamed_gap') {
    return false
  }
  if (input.watchUntil <= 0 || input.nextT > input.watchUntil) return false
  return input.nextT - input.prevT >= (input.gapMs ?? HOST_LOAD_GAP_MS)
}

export function watchTickLateMs(
  elapsed: number,
  tickMs = HOST_LOAD_WATCH_TICK_MS,
  floorMs = HOST_LOAD_WATCH_LATE_MS,
): number | null {
  const late = elapsed - tickMs
  return late >= floorMs ? Math.round(late) : null
}

export function isHostLoadWatchActive(now = nowMs()): boolean {
  return watchUntil > 0 && now <= watchUntil
}

function stopWatchTimer(): void {
  if (watchTimer == null) return
  clearTimeout(watchTimer)
  watchTimer = null
}

function publishWindow(): void {
  try {
    ;(
      window as Window & { __sepzokLoadTrace?: unknown }
    ).__sepzokLoadTrace = { steps: steps.slice() }
  } catch {
    /* window missing in tests */
  }
}

export function armHostLoadWatch(windowMs = HOST_LOAD_WATCH_WINDOW_MS): void {
  stopWatchTimer()
  laneNoted.clear()
  watchLateCount = 0
  watchLast = nowMs()
  watchUntil = watchLast + windowMs
  publishWindow()
  if (typeof setTimeout !== 'function') return
  const tick = () => {
    watchTimer = null
    const now = nowMs()
    const late = watchTickLateMs(now - watchLast)
    if (late != null && watchLateCount < HOST_LOAD_WATCH_LATE_MAX) {
      watchLateCount += 1
      const prev = steps.at(-1)
      noteHostLoad('watch_late', now - watchLast, {
        late,
        after: prev?.name,
      })
    }
    watchLast = now
    if (now < watchUntil) {
      watchTimer = setTimeout(tick, HOST_LOAD_WATCH_TICK_MS)
    }
  }
  watchTimer = setTimeout(tick, HOST_LOAD_WATCH_TICK_MS)
}

export function noteWatchedLaneLoad(
  name: string,
  runMs: number,
  via = 'idle',
): void {
  if (!isHostLoadWatchActive()) return
  if (laneNoted.has(name) && runMs < HOST_LOAD_LANE_NOTE_MS) return
  laneNoted.add(name)
  noteHostLoad(name, runMs, { via })
}

export function noteHostLoad(
  name: string,
  dur?: number,
  data?: Record<string, unknown>,
): HostLoadStep {
  loadPersisted()
  const row: HostLoadStep = {
    name: (name || 'load').slice(0, 48),
    t: Math.round(nowMs() * 10) / 10,
    wall: wallMs(),
    dur:
      typeof dur === 'number' && Number.isFinite(dur)
        ? Math.round(dur * 10) / 10
        : undefined,
    data: compactLoadData(data),
  }
  const prev = steps.at(-1)
  if (
    prev &&
    shouldNoteLoadGap({
      prevName: prev.name,
      prevT: prev.t,
      nextName: row.name,
      nextT: row.t,
      watchUntil,
    })
  ) {
    steps.push({
      name: 'unnamed_gap',
      t: row.t,
      wall: row.wall,
      dur: Math.round((row.t - prev.t) * 10) / 10,
      data: compactLoadData({ after: prev.name }),
    })
  }
  steps.push(row)
  if (steps.length > HOST_LOAD_TRACE_MAX) {
    // Keep cold-start milestones — ring eviction must not erase dock/lists.
    const pinned = new Set([
      'js_start',
      'create_root',
      'chrome_ready',
      'dock_mounted',
      'dock_interactive',
      'lists_ready',
    ])
    while (steps.length > HOST_LOAD_TRACE_MAX) {
      const dropAt = steps.findIndex((s) => !pinned.has(s.name))
      if (dropAt < 0) break
      steps.splice(dropAt, 1)
    }
  }
  const extra = [
    `t=${Math.round(row.t)}`,
    row.dur != null ? `dur=${row.dur}` : '',
  ]
    .filter(Boolean)
    .join(' ')
  try {
    if (row.data) console.info(`[pocket:load] ${row.name} ${extra}`, row.data)
    else console.info(`[pocket:load] ${row.name} ${extra}`)
  } catch {
    /* console may be unavailable */
  }
  schedulePersist()
  publishWindow()
  return row
}

export function measureHostLoad<T>(
  name: string,
  fn: () => T,
  data?: Record<string, unknown>,
): T {
  const t0 = nowMs()
  try {
    return fn()
  } finally {
    noteHostLoad(name, nowMs() - t0, data)
  }
}

export async function measureHostLoadAsync<T>(
  name: string,
  fn: () => Promise<T>,
  data?: Record<string, unknown>,
): Promise<T> {
  const t0 = nowMs()
  try {
    const value = await fn()
    noteHostLoad(
      name,
      nowMs() - t0,
      value && typeof value === 'object' && 'length' in value
        ? { ...data, n: Number((value as { length: number }).length) }
        : data,
    )
    return value
  } catch (err) {
    noteHostLoad(name, nowMs() - t0, { ...data, err: 1 })
    throw err
  }
}

export function resetHostLoadTraceForTests(): void {
  steps.length = 0
  loaded = true
  laneNoted.clear()
  watchUntil = 0
  watchLast = 0
  watchLateCount = 0
  stopWatchTimer()
  if (persistTimer != null) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
}
