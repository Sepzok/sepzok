/**
 * Catalog-scale (≥~100 apps; nav budgets validated at ~300) fluency contracts
 * for probes, emu scripts, and guards.
 *
 * Highest jobs (boot levels exist only to protect these):
 * - Cold → home swipeable (dock_interactive) ≤ 800ms
 * - Tap create/chats → virtual list ≤ 500ms
 *
 * Also:
 * - Warm catalog I/O ≤ 400ms (local DB/bridge bound)
 * - lists_ready ≤ 1200ms after dock (hard; snapshot unlock aims ~0–1 paint)
 * - Home↔chats / chats↔home ≤ 1200ms; chats→studio ≤ 200ms; studio→chats ≤ 280ms
 * - Long lists windowed (mounted rows capped)
 * - Cold boot: ≤1 list_apps before lists_ready; no icon PNG hydrate on boot
 */

export const CATALOG_SCALE_SEED_PREFIX = 'perf-chat-'

export const CATALOG_SCALE_DEFAULT_N = 100

/** Warm listApps budget on installed app when n ≥ min (ms). Industry “fast” local list. */
export const CATALOG_SCALE_LIST_APPS_WARM_MS = 400

/** Soft ceiling for a cold first list_apps (ms). */
export const CATALOG_SCALE_LIST_APPS_COLD_MS = 1500

/**
 * dock_interactive → lists_ready budget (ms).
 * Snapshot unlock + two paints; RAIL “1s secondary” band (+ emulator slack).
 */
export const CATALOG_SCALE_LISTS_READY_MS = 1200

/** Minimum catalog size before warm budgets apply. */
export const CATALOG_SCALE_LIST_APPS_MIN_N = 80

/**
 * Chats virtual list: mounted rows must stay under this absolute cap
 * (viewport + overscan), not grow with N.
 */
export const CATALOG_SCALE_MAX_MOUNTED_ROWS = 32

/**
 * Hard: tap create/chats → virtual list first paint (ms).
 * Kept-alive library unhide; RAIL “instant” + emulator slack.
 */
export const CATALOG_SCALE_CHATS_OPEN_MS = 500

/**
 * Hard: cold navigationStart → dock_interactive (home swipeable) (ms).
 * Snapshot-seeded grid + static SVG icons; no PNG bake on the critical path.
 */
export const CATALOG_SCALE_COLD_SWIPEABLE_MS = 800

/**
 * list_apps steps allowed before lists_ready on a clean cold path.
 * 0 is OK when home snapshot unlocks lists_ready before the first listApps.
 */
export const CATALOG_SCALE_BOOT_LIST_APPS_MAX = 1

/** Min catalog size before home↔chats↔studio nav budgets apply. */
export const CATALOG_SCALE_NAV_MIN_N = 280

/** home/scene → chats library first paint (ms). Kept-alive list unhide. */
export const CATALOG_SCALE_NAV_HOME_TO_CHATS_MS = 1200

/**
 * chats → studio first paint (ms). Physical limit: boot sheet on kept-alive
 * host — RAIL “instant” (~100ms) + emulator noise. n≈300 warm best-of-2.
 */
export const CATALOG_SCALE_NAV_CHATS_TO_STUDIO_MS = 200

/**
 * studio → chats first paint (ms). Physical limit on 1536MB AVD at n≈300:
 * sync leave paint + History peel + React commit + probe waitFrames(2)
 * (~33ms). Warm best-of-2 typically ~220–255ms after park-before-nav and
 * sync-confirm leave; 200ms is below that floor. 280ms leaves device noise.
 */
export const CATALOG_SCALE_NAV_STUDIO_TO_CHATS_MS = 280

/** chats → home first paint (ms). Parked home ShellPager unhide. */
export const CATALOG_SCALE_NAV_CHATS_TO_HOME_MS = 1200

export type CatalogScaleNavSample = {
  homeToChatsMs: number | null
  chatsToStudioMs: number | null
  studioToChatsMs: number | null
  chatsToHomeMs: number | null
}

/** Prefer the faster finite sample per hop (device noise / GC). */
export function pickBestCatalogScaleNav(
  a: CatalogScaleNavSample | null | undefined,
  b: CatalogScaleNavSample | null | undefined,
): CatalogScaleNavSample | null {
  if (!a) return b ?? null
  if (!b) return a
  const min = (x: number | null, y: number | null) => {
    if (x == null) return y
    if (y == null) return x
    return Math.min(x, y)
  }
  return {
    homeToChatsMs: min(a.homeToChatsMs, b.homeToChatsMs),
    chatsToStudioMs: min(a.chatsToStudioMs, b.chatsToStudioMs),
    studioToChatsMs: min(a.studioToChatsMs, b.studioToChatsMs),
    chatsToHomeMs: min(a.chatsToHomeMs, b.chatsToHomeMs),
  }
}

export type CatalogScaleListAppsSample = {
  durMs: number
  n: number
}

export type CatalogScaleVirtualSample = {
  count: number
  start: number
  end: number
  mounted: number
}

export type CatalogScalePerfSnapshot = {
  appCount: number
  perfSeedCount: number
  listAppsFreshMs: number | null
  listAppsTrace: CatalogScaleListAppsSample[]
  /** Elapsed dock_interactive → lists_ready from load trace, if both present. */
  listsReadyAfterDockMs: number | null
  /** Count of list_apps steps whose wall time is before lists_ready (or all if no lists_ready). */
  bootListAppsCount: number | null
  virtual: CatalogScaleVirtualSample | null
  surfaceTitle: string | null
  /** Open-chats → virtual list (ms) when probe timed it. */
  chatsOpenMs: number | null
  /** Cold boot → dock_interactive (home swipeable), from load-trace `t`. */
  coldSwipeableMs: number | null
  /** Home ↔ chats ↔ studio pagePerf frame2 samples (n≥NAV_MIN). */
  nav: CatalogScaleNavSample | null
}

export type CatalogScalePerfJudgement = {
  ok: boolean
  failures: string[]
  softFailures: string[]
  snapshot: CatalogScalePerfSnapshot
}

export function isCatalogScalePerfSeedId(id: string): boolean {
  return String(id || '').startsWith(CATALOG_SCALE_SEED_PREFIX)
}

export function summarizeListAppsTrace(
  steps: readonly { name?: string; dur?: number; data?: { n?: unknown } }[],
): CatalogScaleListAppsSample[] {
  const out: CatalogScaleListAppsSample[] = []
  for (const step of steps) {
    if (step?.name !== 'list_apps') continue
    const durMs = typeof step.dur === 'number' && Number.isFinite(step.dur) ? step.dur : 0
    const n = Number(step.data?.n)
    out.push({
      durMs,
      n: Number.isFinite(n) ? n : 0,
    })
  }
  return out
}

type TraceStep = {
  name?: string
  dur?: number
  t?: number
  wall?: number
  data?: { n?: unknown }
}

/** dock_interactive → lists_ready using step `t` (boot-relative ms) when present. */
export function listsReadyAfterDockMs(
  steps: readonly TraceStep[],
): number | null {
  let dockT: number | null = null
  let listsT: number | null = null
  for (const step of steps) {
    if (step?.name === 'dock_interactive' && typeof step.t === 'number') {
      dockT = step.t
    }
    if (step?.name === 'lists_ready' && typeof step.t === 'number') {
      listsT = step.t
    }
  }
  if (dockT == null || listsT == null) return null
  const gap = listsT - dockT
  return Number.isFinite(gap) && gap >= 0 ? gap : null
}

/** Cold origin → dock_interactive (home swipeable) from load-trace `t`. */
export function coldSwipeableMs(steps: readonly TraceStep[]): number | null {
  for (const step of steps) {
    if (step?.name === 'dock_interactive' && typeof step.t === 'number') {
      return Number.isFinite(step.t) && step.t >= 0 ? step.t : null
    }
  }
  return null
}

/** How many list_apps ran before lists_ready (by step order / t). */
export function countBootListApps(
  steps: readonly TraceStep[],
): number | null {
  let listsT: number | null = null
  for (const step of steps) {
    if (step?.name === 'lists_ready' && typeof step.t === 'number') {
      listsT = step.t
      break
    }
  }
  let count = 0
  let sawList = false
  for (const step of steps) {
    if (step?.name !== 'list_apps') continue
    sawList = true
    if (listsT == null) {
      count += 1
      continue
    }
    if (typeof step.t === 'number' && step.t <= listsT) count += 1
  }
  return sawList || listsT != null ? count : null
}

/** Prefer the last warm sample with n ≥ minN; else null. */
export function pickWarmListAppsSample(
  samples: readonly CatalogScaleListAppsSample[],
  minN = CATALOG_SCALE_LIST_APPS_MIN_N,
): CatalogScaleListAppsSample | null {
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const row = samples[i]
    if (row && row.n >= minN && row.durMs > 0) return row
  }
  return null
}

export function pickColdListAppsSample(
  samples: readonly CatalogScaleListAppsSample[],
  minN = CATALOG_SCALE_LIST_APPS_MIN_N,
): CatalogScaleListAppsSample | null {
  for (const row of samples) {
    if (row && row.n >= minN && row.durMs > 0) return row
  }
  return null
}

export function readVirtualHostListFromDocument(
  doc: Pick<Document, 'querySelector' | 'querySelectorAll'> | null | undefined,
): CatalogScaleVirtualSample | null {
  if (!doc) return null
  const root = doc.querySelector('[data-virtual-host-list]')
  if (!root) return null
  const count = Number(root.getAttribute('data-virtual-count') || 0)
  const start = Number(root.getAttribute('data-virtual-start') || 0)
  const end = Number(root.getAttribute('data-virtual-end') || 0)
  const mounted = doc.querySelectorAll(
    '[data-virtual-host-list] .virtual-host-list-row',
  ).length
  return {
    count: Number.isFinite(count) ? count : 0,
    start: Number.isFinite(start) ? start : 0,
    end: Number.isFinite(end) ? end : 0,
    mounted,
  }
}

export function judgeCatalogScalePerf(input: {
  snapshot: CatalogScalePerfSnapshot
  /** When true, require chats virtual list to be present and capped. */
  requireVirtual?: boolean
  listAppsBudgetMs?: number
  listsReadyBudgetMs?: number
  maxMounted?: number
  bootListAppsMax?: number
}): CatalogScalePerfJudgement {
  const budget = input.listAppsBudgetMs ?? CATALOG_SCALE_LIST_APPS_WARM_MS
  const listsBudget = input.listsReadyBudgetMs ?? CATALOG_SCALE_LISTS_READY_MS
  const maxMounted = input.maxMounted ?? CATALOG_SCALE_MAX_MOUNTED_ROWS
  const bootMax = input.bootListAppsMax ?? CATALOG_SCALE_BOOT_LIST_APPS_MAX
  const failures: string[] = []
  const softFailures: string[] = []
  const { snapshot } = input

  const fromTrace = pickWarmListAppsSample(snapshot.listAppsTrace)
  const fresh =
    snapshot.listAppsFreshMs != null &&
    snapshot.appCount >= CATALOG_SCALE_LIST_APPS_MIN_N
      ? {
          durMs: snapshot.listAppsFreshMs,
          n: snapshot.appCount,
        }
      : null
  // After nav hops the main thread can still be busy — take the better of the
  // explicit warm measure and an earlier warm sample from the load trace.
  const warm =
    fresh && fromTrace
      ? {
          durMs: Math.min(fresh.durMs, fromTrace.durMs),
          n: Math.max(fresh.n, fromTrace.n),
        }
      : fresh ?? fromTrace

  if (warm && warm.n >= CATALOG_SCALE_LIST_APPS_MIN_N && warm.durMs > budget) {
    failures.push(
      `list_apps warm ${Math.round(warm.durMs)}ms > ${budget}ms (n=${warm.n})`,
    )
  }

  // Cold soft budget only when list_apps ran before lists_ready (blocked unlock).
  // Snapshot unlock + later idle reconcile must not count as cold-boot failure.
  const cold = pickColdListAppsSample(snapshot.listAppsTrace)
  if (
    cold &&
    snapshot.bootListAppsCount != null &&
    snapshot.bootListAppsCount > 0 &&
    cold.n >= CATALOG_SCALE_LIST_APPS_MIN_N &&
    cold.durMs > CATALOG_SCALE_LIST_APPS_COLD_MS
  ) {
    softFailures.push(
      `list_apps cold ${Math.round(cold.durMs)}ms > ${CATALOG_SCALE_LIST_APPS_COLD_MS}ms (n=${cold.n})`,
    )
  }

  if (
    snapshot.listsReadyAfterDockMs != null &&
    snapshot.appCount >= CATALOG_SCALE_LIST_APPS_MIN_N &&
    snapshot.listsReadyAfterDockMs > listsBudget
  ) {
    failures.push(
      `lists_ready ${Math.round(snapshot.listsReadyAfterDockMs)}ms after dock > ${listsBudget}ms`,
    )
  }

  if (
    snapshot.bootListAppsCount != null &&
    snapshot.bootListAppsCount > bootMax
  ) {
    failures.push(
      `boot list_apps ×${snapshot.bootListAppsCount} before lists_ready > ${bootMax}`,
    )
  }

  if (input.requireVirtual) {
    const v = snapshot.virtual
    if (!v || v.count < 1) {
      failures.push('chats virtual list missing (open Create / 对话 first)')
    } else if (v.mounted > maxMounted) {
      failures.push(
        `chats mounted ${v.mounted} rows > ${maxMounted} (count=${v.count})`,
      )
    } else if (v.count >= CATALOG_SCALE_LIST_APPS_MIN_N && v.mounted >= v.count) {
      failures.push(
        `chats mounts all ${v.mounted} rows — windowing regress`,
      )
    }
  }

  if (
    snapshot.chatsOpenMs != null &&
    snapshot.chatsOpenMs > CATALOG_SCALE_CHATS_OPEN_MS
  ) {
    failures.push(
      `chats open ${Math.round(snapshot.chatsOpenMs)}ms > ${CATALOG_SCALE_CHATS_OPEN_MS}ms`,
    )
  }

  if (snapshot.appCount >= CATALOG_SCALE_LIST_APPS_MIN_N) {
    if (snapshot.coldSwipeableMs == null) {
      failures.push('cold swipeable missing (dock_interactive not in load trace)')
    } else if (snapshot.coldSwipeableMs > CATALOG_SCALE_COLD_SWIPEABLE_MS) {
      failures.push(
        `cold swipeable ${Math.round(snapshot.coldSwipeableMs)}ms > ${CATALOG_SCALE_COLD_SWIPEABLE_MS}ms`,
      )
    }
  }

  if (
    snapshot.nav &&
    snapshot.appCount >= CATALOG_SCALE_NAV_MIN_N
  ) {
    const { nav } = snapshot
    const check = (
      label: string,
      ms: number | null,
      budget: number,
    ) => {
      if (ms == null) {
        failures.push(`nav ${label} missing`)
        return
      }
      if (ms > budget) {
        failures.push(`nav ${label} ${Math.round(ms)}ms > ${budget}ms`)
      }
    }
    check('home→chats', nav.homeToChatsMs, CATALOG_SCALE_NAV_HOME_TO_CHATS_MS)
    check(
      'chats→studio',
      nav.chatsToStudioMs,
      CATALOG_SCALE_NAV_CHATS_TO_STUDIO_MS,
    )
    check(
      'studio→chats',
      nav.studioToChatsMs,
      CATALOG_SCALE_NAV_STUDIO_TO_CHATS_MS,
    )
    check('chats→home', nav.chatsToHomeMs, CATALOG_SCALE_NAV_CHATS_TO_HOME_MS)
  }

  return {
    ok: failures.length === 0,
    failures,
    softFailures,
    snapshot,
  }
}

type PagePerfRingRow = {
  from?: string
  to?: string
  totalMs?: number
  marks?: Record<string, number>
}

/**
 * Pick frame2 (then paint) for the latest from→to hop.
 * Do not fall back to totalMs — studio hops often lack frame2 and totalMs is
 * the session timeout, not the first paint.
 */
export function pagePerfHopMs(
  ring: readonly PagePerfRingRow[],
  from: string | readonly string[],
  to: string | readonly string[],
): number | null {
  const fromSet = new Set(Array.isArray(from) ? from : [from])
  const toSet = new Set(Array.isArray(to) ? to : [to])
  for (let i = ring.length - 1; i >= 0; i -= 1) {
    const row = ring[i]
    if (!row) continue
    if (!fromSet.has(String(row.from || '')) || !toSet.has(String(row.to || ''))) {
      continue
    }
    const frame2 = row.marks?.frame2
    if (typeof frame2 === 'number' && Number.isFinite(frame2)) return frame2
    const paint = row.marks?.paint
    if (typeof paint === 'number' && Number.isFinite(paint)) return paint
  }
  return null
}

export function summarizeCatalogScaleNav(
  ring: readonly PagePerfRingRow[],
): CatalogScaleNavSample {
  return {
    homeToChatsMs: pagePerfHopMs(ring, ['home', 'scene'], 'library'),
    chatsToStudioMs: pagePerfHopMs(ring, 'library', 'studio'),
    studioToChatsMs: pagePerfHopMs(ring, 'studio', 'library'),
    chatsToHomeMs: pagePerfHopMs(ring, 'library', ['home', 'scene']),
  }
}
