/**
 * Phone home icon grid math — same numbers as host `src/lib/library/appScreenPager.ts`.
 * DSH always uses the phone 4-column grid (not Mac desktop 6).
 */

export const APP_SCREEN_COLS = 4
export const APP_SCREEN_MIN_ROWS = 1
export const APP_SCREEN_ICON_SIZE = 56
/** cell 78 + row-gap 12, measured on a 390×844 apps page. */
export const APP_SCREEN_FALLBACK_ROW_H = 90
export const APP_SCREEN_DOTS_H = 32
export const APP_SCREEN_PAD_TOP = 16
export const APP_SCREEN_PAD_BOTTOM = 8
export const APP_SCREEN_PAD_Y = APP_SCREEN_PAD_TOP + APP_SCREEN_PAD_BOTTOM
export const APP_SCREEN_ROW_GAP = 12
export const APP_SCREEN_FALLBACK_ROWS = 4

/** Logical phone frame used by the host desktop phone slot. */
export const DSH_PHONE_W = 390
export const DSH_PHONE_H = 844
export const DSH_PHONE_ASPECT = DSH_PHONE_W / DSH_PHONE_H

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
  return Math.max(
    APP_SCREEN_MIN_ROWS,
    Math.floor((usable + Math.max(0, gap)) / rowH),
  )
}

export function appScreenPageSize(
  rows: number,
  cols: number = APP_SCREEN_COLS,
): number {
  return Math.max(cols, Math.max(APP_SCREEN_MIN_ROWS, rows) * cols)
}

export function paginateAppScreenCells<T>(
  cells: readonly T[],
  pageSize: number,
): T[][] {
  const size = Math.max(1, pageSize)
  if (cells.length === 0) return []
  const pages: T[][] = []
  for (let i = 0; i < cells.length; i += size) {
    pages.push(cells.slice(i, size + i) as T[])
  }
  return pages
}

export function clampAppScreenIndex(index: number, pageCount: number): number {
  if (pageCount <= 0) return 0
  if (!Number.isFinite(index)) return 0
  return Math.max(0, Math.min(pageCount - 1, Math.trunc(index)))
}
