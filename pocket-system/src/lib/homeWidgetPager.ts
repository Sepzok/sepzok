import {
  clampAppScreenIndex,
  defaultAppScreenIndex,
} from './library/appScreenPager.ts'
import { HOME_WIDGET_CELL_COST } from './homeWidget.ts'
import type { HomeWidgetSize } from '../types.ts'

export const HOME_WIDGET_PAGE_CELLS = 4
export const HOME_WIDGET_COLS = 2
export const HOME_WIDGET_ROWS = 2

export type HomeWidgetPageItem =
  | {
      kind: 'widget'
      id: string
      appId: string
      size: HomeWidgetSize
      addedAt: number
    }
  | { kind: 'add'; id: 'add'; size: 's' }

export function homeWidgetCellCost(size: HomeWidgetSize): number {
  return HOME_WIDGET_CELL_COST[size]
}

export function packHomeWidgetPages(
  items: readonly HomeWidgetPageItem[],
): HomeWidgetPageItem[][] {
  const pages: HomeWidgetPageItem[][] = []
  let current: HomeWidgetPageItem[] = []
  let used = 0
  for (const item of items) {
    const cost = homeWidgetCellCost(item.size)
    if (cost > HOME_WIDGET_PAGE_CELLS) continue
    if (used + cost > HOME_WIDGET_PAGE_CELLS) {
      if (current.length) pages.push(current)
      current = []
      used = 0
    }
    current.push(item)
    used += cost
  }
  if (current.length) pages.push(current)
  return pages
}

/** Pins first (already oldest→newest), then an add tile on the last page. */
export function buildHomeWidgetPageItems(input: {
  widgets: readonly {
    appId: string
    size: HomeWidgetSize
    addedAt: number
  }[]
  includeAdd: boolean
}): HomeWidgetPageItem[] {
  const items: HomeWidgetPageItem[] = input.widgets.map((row) => ({
    kind: 'widget',
    id: row.appId,
    appId: row.appId,
    size: row.size,
    addedAt: row.addedAt,
  }))
  if (input.includeAdd) {
    items.push({ kind: 'add', id: 'add', size: 's' })
  }
  return items
}

export function homeWidgetPageCount(pages: readonly unknown[]): number {
  return pages.length
}

export { clampAppScreenIndex, defaultAppScreenIndex }

export function homeWidgetNeighbors(
  index: number,
  pageCount: number,
): { before: number | null; after: number | null } {
  if (pageCount <= 1) return { before: null, after: null }
  const safe = clampAppScreenIndex(index, pageCount)
  return {
    before: safe > 0 ? safe - 1 : pageCount - 1,
    after: safe < pageCount - 1 ? safe + 1 : 0,
  }
}

/** Pages whose iframes may mount: current + peek neighbors. */
export function homeWidgetMountedPageIndexes(
  index: number,
  pageCount: number,
): number[] {
  if (pageCount <= 0) return []
  const safe = clampAppScreenIndex(index, pageCount)
  const { before, after } = homeWidgetNeighbors(safe, pageCount)
  const out = [safe]
  if (before != null && !out.includes(before)) out.push(before)
  if (after != null && !out.includes(after)) out.push(after)
  return out
}

export function shouldForwardWidgetTap(input: {
  locked: boolean
  manage: boolean
}): 'none' | 'sheet' | 'iframe' {
  if (input.locked) return 'none'
  return input.manage ? 'sheet' : 'iframe'
}
