/** Paginate the apps-page icon grid into follow-finger screens. */

import type { PocketApp } from '../../types.ts'
import { shouldHideFromLauncher } from '../libraryOrg.ts'

export const APP_SCREEN_COLS = 4
/**
 * Legacy wider row for a full-page desktop springboard.
 * Desktop home is a phone-framed launcher now — do not use for that surface.
 */
export const DESKTOP_APP_SCREEN_COLS = 6
export const APP_SCREEN_MIN_ROWS = 1
/** Home, manage, and reposition share this badge size. */
export const APP_SCREEN_ICON_SIZE = 56
/** cell 78 + row-gap 12, measured on a 390×844 apps page. */
export const APP_SCREEN_FALLBACK_ROW_H = 90
/** Page-indicator strip below the last icon row. Visual dots stay 6px. */
export const APP_SCREEN_DOTS_H = 32
/**
 * Home thumb chrome: page dots above full-width chat dock (`.home-bottom-stack`).
 * Keep in sync with `.home-chat-dock` / stack height on mobile.
 */
export const HOME_PAGER_CHROME_H = 120
/** Home top info bar (status / parked). */
export const HOME_INFO_BAR_H = 52
/** Matches `.apps-icon-grid` padding-top. */
export const APP_SCREEN_PAD_TOP = 16
/** Matches `.apps-icon-grid` / pager pane padding-bottom. */
export const APP_SCREEN_PAD_BOTTOM = 8
export const APP_SCREEN_PAD_Y = APP_SCREEN_PAD_TOP + APP_SCREEN_PAD_BOTTOM
/** Matches `.apps-icon-grid` row-gap. `rowH` is cell height plus this gap. */
export const APP_SCREEN_ROW_GAP = 12
export const APP_SCREEN_FALLBACK_ROWS = 4

export type AppScreenDraft = {
  id: string
  name: string
  icon?: PocketApp['icon']
}

export type AppScreenCell<T> =
  | { kind: 'draft'; id: 'draft'; draft: AppScreenDraft }
  | { kind: 'app'; id: string; app: T }

export type AppScreenSortable = {
  id: string
  name?: string
  createdAt?: number
  createPending?: boolean
  lastOpenedAt?: number
}

/** Oldest apps stay in front; new ones append. Missing createdAt sorts first. */
export function sortAppsOldestFirst<T extends AppScreenSortable>(
  apps: readonly T[],
): T[] {
  return [...apps].sort((a, b) => {
    const ac = typeof a.createdAt === 'number' ? a.createdAt : 0
    const bc = typeof b.createdAt === 'number' ? b.createdAt : 0
    if (ac !== bc) return ac - bc
    return a.id.localeCompare(b.id)
  })
}

export function buildAppScreenCells<T extends AppScreenSortable>(input: {
  draft?: AppScreenDraft | null
  includeDraft: boolean
  apps: readonly T[]
  sort?: (apps: readonly T[]) => T[]
}): Array<AppScreenCell<T>> {
  const cells: Array<AppScreenCell<T>> = []
  const ordered = (input.sort ?? sortAppsOldestFirst)(input.apps)
  for (const app of ordered) {
    if (
      shouldHideFromLauncher({
        createPending: app.createPending,
        name: app.name ?? '',
        lastOpenedAt: app.lastOpenedAt,
      })
    ) {
      continue
    }
    cells.push({ kind: 'app', id: app.id, app })
  }
  if (input.includeDraft && input.draft) {
    cells.push({ kind: 'draft', id: 'draft', draft: input.draft })
  }
  return cells
}

/** Visible rows that fit the remaining shelf. Always at least one. */
export function measureAppScreenRows(input: {
  viewportH: number
  rowH: number
  dotsH?: number
  padY?: number
  rowGap?: number
}): number {
  const rowH = input.rowH > 0 ? input.rowH : APP_SCREEN_FALLBACK_ROW_H
  if (!(input.viewportH > 0)) return APP_SCREEN_FALLBACK_ROWS
  const chrome =
    (input.dotsH ?? APP_SCREEN_DOTS_H) + (input.padY ?? APP_SCREEN_PAD_Y)
  const usable = input.viewportH - chrome
  if (!(usable > 0)) return APP_SCREEN_MIN_ROWS
  const gap = input.rowGap ?? APP_SCREEN_ROW_GAP
  // N rows use N * cellH + (N - 1) * gap = N * rowH - gap when rowH includes gap.
  return Math.max(
    APP_SCREEN_MIN_ROWS,
    Math.floor((usable + Math.max(0, gap)) / rowH),
  )
}

export function appScreenCols(): number {
  // Desktop compositor home is a 390:844 phone popup (same as run phones),
  // not a full-bleed wide springboard — always the phone 4-column grid.
  return APP_SCREEN_COLS
}

export function appScreenPageSize(rows: number, cols = appScreenCols()): number {
  return Math.max(cols, Math.max(APP_SCREEN_MIN_ROWS, rows) * cols)
}

export function appScreenIndexForCellId<T extends { id: string }>(
  cells: readonly T[],
  pageSize: number,
  cellId: string,
): number | null {
  const id = cellId.trim()
  if (!id) return null
  const index = cells.findIndex((cell) => cell.id === id)
  if (index < 0) return null
  return Math.trunc(index / Math.max(1, pageSize))
}

export function paginateAppScreenCells<T>(
  cells: readonly T[],
  pageSize: number,
): T[][] {
  const size = Math.max(1, pageSize)
  if (cells.length === 0) return []
  const pages: T[][] = []
  for (let i = 0; i < cells.length; i += size) {
    pages.push(cells.slice(i, i + size))
  }
  return pages
}

/**
 * Single source of truth for icon-screen pagination and swipe eligibility.
 *
 * When a fixed `footer` is always rendered (such as Home's bottom chrome),
 * probing with `dotsH = 0` over-counts rows per page and makes `pagesProbe`
 * stay at 1 while the real `pages` overflow to 2 — leaving dots visible but
 * horizontal swipe disabled (`canPage === false`). Always include the fixed
 * footer height in the probe, and derive `canPage` from the real `pageCount`.
 */
export function resolveAppScreenPagingLayout(input: {
  viewportH: number
  rowH: number
  rowGap: number
  lockPageSize?: number | null
  hasFooter: boolean
  footerH?: number
  cellCount: number
  groupSizes?: readonly number[] | null
}): {
  dotsH: number
  pageSize: number
  pageCount: number
  canPage: boolean
} {
  const reservedFooterH = input.hasFooter
    ? input.footerH != null && input.footerH > 0
      ? input.footerH
      : APP_SCREEN_DOTS_H
    : 0
  const countPages = (size: number): number => {
    const safeSize = Math.max(1, size)
    if (input.groupSizes && input.groupSizes.length > 0) {
      let total = 0
      for (const n of input.groupSizes) {
        if (n > 0) total += Math.ceil(n / safeSize)
      }
      return total
    }
    return input.cellCount > 0 ? Math.ceil(input.cellCount / safeSize) : 0
  }
  const locked =
    input.lockPageSize && input.lockPageSize > 0 ? input.lockPageSize : null
  const probePageSize =
    locked ??
    appScreenPageSize(
      measureAppScreenRows({
        viewportH: input.viewportH,
        rowH: input.rowH,
        dotsH: input.hasFooter ? reservedFooterH : 0,
        rowGap: input.rowGap,
      }),
    )
  const needsDots = countPages(probePageSize) > 1
  const dotsH = input.hasFooter
    ? reservedFooterH
    : needsDots
      ? APP_SCREEN_DOTS_H
      : 0
  const pageSize =
    locked ??
    appScreenPageSize(
      measureAppScreenRows({
        viewportH: input.viewportH,
        rowH: input.rowH,
        dotsH,
        rowGap: input.rowGap,
      }),
    )
  const pageCount = Math.max(1, countPages(pageSize))
  return {
    dotsH,
    pageSize,
    pageCount,
    canPage: pageCount > 1,
  }
}

export function clampAppScreenIndex(index: number, pageCount: number): number {
  if (pageCount <= 0) return 0
  if (!Number.isFinite(index)) return 0
  return Math.max(0, Math.min(pageCount - 1, Math.trunc(index)))
}

/** Open on the last screen, where newly appended apps land. */
export function defaultAppScreenIndex(pageCount: number): number {
  return clampAppScreenIndex(pageCount - 1, pageCount)
}

/**
 * Prefer an intentional swipe (`userPageIndex`) over a land focus.
 * `focusIndex` only seeds when the user has not chosen a page yet (the pager
 * effect writes focus into `userPageIndex` on handoff). `focusIndex` 0 is real.
 */
export function resolveAppScreenPageIndex(input: {
  pageCount: number
  userPageIndex: number | null
  focusIndex: number | null
  initialPageIndex?: number | null
}): number {
  const fallback =
    input.initialPageIndex != null
      ? input.initialPageIndex
      : defaultAppScreenIndex(input.pageCount)
  const picked =
    input.userPageIndex != null
      ? input.userPageIndex
      : input.focusIndex != null
        ? input.focusIndex
        : fallback
  return clampAppScreenIndex(picked, input.pageCount)
}

export function cycleAppScreenIndex(
  index: number,
  dir: 1 | -1,
  pageCount: number,
): number {
  if (pageCount <= 1) return clampAppScreenIndex(index, pageCount)
  return (clampAppScreenIndex(index, pageCount) + dir + pageCount) % pageCount
}

/**
 * After a committed swipe animation, if the resolved page will not change,
 * clear settling immediately — the safeIndex layout effect will not run.
 */
export function pagerCommitNeedsIdleUnlock(
  currentSafe: number,
  nextSafe: number,
): boolean {
  return nextSafe === currentSafe
}

/** Neighbor screens for follow-finger peek. One screen has no neighbors. */
export function appScreenNeighbors(
  index: number,
  pageCount: number,
): { before: number | null; after: number | null } {
  if (pageCount <= 1) return { before: null, after: null }
  return {
    before: cycleAppScreenIndex(index, -1, pageCount),
    after: cycleAppScreenIndex(index, 1, pageCount),
  }
}

export function remainingPagerHeight(input: {
  paneTop: number
  paneHeight: number
  pagerTop: number
  pagePadBottom?: number
}): number {
  if (!(input.paneHeight > 0)) return 0
  const pad = Math.max(0, input.pagePadBottom ?? 0)
  return Math.max(0, input.paneTop + input.paneHeight - input.pagerTop - pad)
}

/** IME / subpixel width jitter; rotate is hundreds of px. */
export const APP_SCREEN_WIDTH_SAME_PX = 32
/** Search / chrome settle is tens of px; IME inset is hundreds. */
export const APP_SCREEN_IME_SHRINK_PX = 120

/** Height used by N icon rows, including grid padding. */
export function appScreenContentHeight(input: {
  rows: number
  rowH: number
  padY?: number
  rowGap?: number
}): number {
  const rows = Math.max(0, input.rows)
  const rowH = input.rowH > 0 ? input.rowH : APP_SCREEN_FALLBACK_ROW_H
  const padY = input.padY ?? APP_SCREEN_PAD_Y
  const gap = input.rowGap ?? APP_SCREEN_ROW_GAP
  if (rows <= 0) return padY
  return padY + rows * rowH - gap
}

export function buildNamedAppScreenApps(count: number): Array<{
  id: string
  name: string
  createdAt: number
}> {
  const n = Math.max(0, Math.trunc(count))
  return Array.from({ length: n }, (_, i) => ({
    id: `seed-${i + 1}`,
    name: `演示应用 ${i + 1}`,
    createdAt: i + 1,
  }))
}

/**
 * Keep icon-grid row count stable while the IME insets the pane.
 * Same width: keep a large shrink (keyboard). Modest shrink (search /
 * chrome settling) must take the new height so the last row is not clipped.
 * Width change (rotate): take the new height.
 */
export function resolveStablePagerViewportH(input: {
  current: number
  next: number
  width: number
  lastWidth: number
}): { height: number; width: number } {
  const current = input.current > 0 ? input.current : 0
  const next = input.next
  if (!(next > 0)) return { height: current, width: input.lastWidth }
  const width = Math.round(input.width)
  if (!(width > 0)) {
    return { height: Math.max(current, next), width: input.lastWidth }
  }
  const lastWidth = Math.round(input.lastWidth)
  if (!(lastWidth > 0) || Math.abs(width - lastWidth) >= APP_SCREEN_WIDTH_SAME_PX) {
    return { height: next, width }
  }
  if (current - next >= APP_SCREEN_IME_SHRINK_PX) {
    return { height: current, width: lastWidth }
  }
  return { height: next, width: lastWidth }
}

let rememberedHomePageSize = 0

/** Home pager writes the live page size so reposition can lock to the same grid. */
export function rememberHomeAppScreenPageSize(size: number): void {
  const next = Math.trunc(size)
  rememberedHomePageSize = next > 0 ? next : 0
}

export function peekHomeAppScreenPageSize(): number | null {
  return rememberedHomePageSize > 0 ? rememberedHomePageSize : null
}
