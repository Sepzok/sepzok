import {
  createGuideCategoryTitles,
  matchCreateGuideCategoryTitle,
} from '../createGuide/taxonomyBrowse.ts'
import { normalizeCategoryName } from '../libraryOrg.ts'
import {
  paginateAppScreenCells,
  type AppScreenCell,
  type AppScreenDraft,
  type AppScreenSortable,
} from './appScreenPager.ts'
import { sortAppsByIconOrder } from './iconOrder.ts'

export type HomeBrowseSortable = AppScreenSortable & {
  category?: string
  lastOpenedAt?: number
}

export type CategoryPageGroup<T> = {
  kind: 'favorite' | 'category'
  /** Normalized category name when `kind === 'category'`. */
  category?: string
  cells: AppScreenCell<T>[]
}

/** One physical home screen after splitting labeled groups by pageSize. */
export type HomePhysicalPageLabel = {
  kind: 'favorite' | 'category' | 'chrono'
  /** Category display name when `kind === 'category'`. */
  name?: string
  /** 1-based index within the logical group (or among chrono pages). */
  index: number
  /** Total physical pages in that group (or chrono pageCount). */
  total: number
}

/** One top category tab mapped to its physical page range in category browse. */
export type CategoryPageTab = {
  id: string
  kind: 'favorite' | 'category'
  /** Category display name when `kind === 'category'`. */
  name?: string
  /** 0-based physical page index where this category starts. */
  startPage: number
  /** Number of physical pages occupied by this category. */
  pageCount: number
}

function homeBrowseCategoryKey(
  raw: string | undefined,
  locale: 'zh-CN' | 'en',
): string {
  const n = normalizeCategoryName(raw)
  if (!n) return ''
  return matchCreateGuideCategoryTitle(n, locale) ?? n
}

export function buildCategoryPageGroups<T extends HomeBrowseSortable>(input: {
  apps: readonly T[]
  favoriteIds: readonly string[]
  iconOrder: readonly string[]
  draft?: AppScreenDraft | null
  includeDraft: boolean
  locale?: 'zh-CN' | 'en'
}): CategoryPageGroup<T>[] {
  const locale = input.locale === 'en' ? 'en' : 'zh-CN'
  const byId = new Map(input.apps.map((app) => [app.id, app]))
  const groups: CategoryPageGroup<T>[] = []

  const favApps = input.favoriteIds
    .map((id) => byId.get(id))
    .filter((app): app is T => Boolean(app))
  if (favApps.length > 0) {
    groups.push({
      kind: 'favorite',
      cells: sortAppsByIconOrder(favApps, input.iconOrder).map((app) => ({
        kind: 'app' as const,
        id: app.id,
        app,
      })),
    })
  }

  const keyOf = (app: T) => homeBrowseCategoryKey(app.category, locale)
  const catalog = createGuideCategoryTitles(locale)
  const catalogSet = new Set(catalog)
  const seen = new Set<string>()

  for (const category of catalog) {
    const inCat = input.apps.filter((app) => keyOf(app) === category)
    if (inCat.length === 0) continue
    seen.add(category)
    groups.push({
      kind: 'category',
      category,
      cells: sortAppsByIconOrder(inCat, input.iconOrder).map((app) => ({
        kind: 'app' as const,
        id: app.id,
        app,
      })),
    })
  }

  const manuals = [
    ...new Set(input.apps.map(keyOf).filter((name) => name && !catalogSet.has(name))),
  ].sort((a, b) => a.localeCompare(b))
  for (const category of manuals) {
    if (seen.has(category)) continue
    const inCat = input.apps.filter((app) => keyOf(app) === category)
    if (inCat.length === 0) continue
    groups.push({
      kind: 'category',
      category,
      cells: sortAppsByIconOrder(inCat, input.iconOrder).map((app) => ({
        kind: 'app' as const,
        id: app.id,
        app,
      })),
    })
  }

  if (input.includeDraft && input.draft) {
    const draftCell: AppScreenCell<T> = {
      kind: 'draft',
      id: 'draft',
      draft: input.draft,
    }
    if (groups.length === 0) {
      groups.push({ kind: 'category', category: '', cells: [draftCell] })
    } else {
      const last = groups.length - 1
      const lastGroup = groups[last]
      if (lastGroup) {
        groups[last] = {
          ...lastGroup,
          cells: [...lastGroup.cells, draftCell],
        }
      }
    }
  }

  return groups
}

/** Cell arrays for the pager (`pageGroups` prop). */
export function categoryGroupCells<T>(
  groups: readonly CategoryPageGroup<T>[],
): AppScreenCell<T>[][] {
  return groups.map((group) => group.cells)
}

/** Split each logical group into physical pages of `pageSize` (same label consecutive). */
export function physicalPagesFromGroups<T>(
  groups: readonly (readonly T[])[],
  pageSize: number,
): T[][] {
  const size = Math.max(1, pageSize)
  const pages: T[][] = []
  for (const group of groups) {
    if (group.length === 0) continue
    pages.push(...paginateAppScreenCells([...group], size))
  }
  return pages
}

/** Physical-page descriptors for category browse (favorites + named categories). */
export function buildCategoryPhysicalPageLabels<T>(
  groups: readonly CategoryPageGroup<T>[],
  pageSize: number,
): HomePhysicalPageLabel[] {
  const size = Math.max(1, pageSize)
  const labels: HomePhysicalPageLabel[] = []
  for (const group of groups) {
    if (group.cells.length === 0) continue
    const parts = paginateAppScreenCells(group.cells, size)
    const total = Math.max(1, parts.length)
    for (let i = 0; i < parts.length; i += 1) {
      labels.push(
        group.kind === 'favorite'
          ? { kind: 'favorite', index: i + 1, total }
          : {
              kind: 'category',
              name: group.category ?? '',
              index: i + 1,
              total,
            },
      )
    }
  }
  return labels
}

/** Top category tabs mapped to physical page ranges for category browse. */
export function buildCategoryPageTabs<T>(
  groups: readonly CategoryPageGroup<T>[],
  pageSize: number,
): CategoryPageTab[] {
  const size = Math.max(1, pageSize)
  const tabs: CategoryPageTab[] = []
  let startPage = 0
  for (const group of groups) {
    if (group.cells.length === 0) continue
    const parts = paginateAppScreenCells(group.cells, size)
    const pageCount = Math.max(1, parts.length)
    tabs.push(
      group.kind === 'favorite'
        ? {
            id: 'favorite',
            kind: 'favorite',
            startPage,
            pageCount,
          }
        : {
            id: `category:${group.category ?? ''}`,
            kind: 'category',
            name: group.category ?? '',
            startPage,
            pageCount,
          },
    )
    startPage += pageCount
  }
  return tabs
}

/** Physical-page descriptors for chrono (recent) browse. */
export function buildChronoPhysicalPageLabels(
  pageCount: number,
): HomePhysicalPageLabel[] {
  const total = Math.max(1, pageCount)
  return Array.from({ length: total }, (_, i) => ({
    kind: 'chrono' as const,
    index: i + 1,
    total,
  }))
}

/** Format a physical page label with caller-supplied copy. */
export function formatHomePhysicalPageLabel(
  label: HomePhysicalPageLabel,
  copy: {
    favorite: string
    category: (name: string, n: number) => string
    chrono: (n: number, total: number) => string
  },
): string {
  if (label.kind === 'favorite') {
    return copy.category(copy.favorite, label.index)
  }
  if (label.kind === 'category') {
    const name = (label.name ?? '').trim()
    if (!name) return copy.chrono(label.index, label.total)
    return copy.category(name, label.index)
  }
  return copy.chrono(label.index, label.total)
}
