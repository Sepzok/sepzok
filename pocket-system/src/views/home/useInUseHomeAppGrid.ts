import { useMemo } from 'react'
import type { InUseDraft } from './inUseHomeModel.ts'
import type { PocketApp } from '../../types'
import {
  buildAppScreenCells,
  sortAppsOldestFirst,
} from '../../lib/library/appScreenPager.ts'
import {
  buildCategoryPageGroups,
  buildCategoryPageTabs,
  buildCategoryPhysicalPageLabels,
  buildChronoPhysicalPageLabels,
  categoryGroupCells,
  formatHomePhysicalPageLabel,
} from '../../lib/library/homeBrowsePages.ts'
import {
  filterAppScreenCellsBySearch,
  normalizeLibrarySearchQuery,
} from '../../lib/library/search.ts'
import { loadHomeBrowseMode } from '../../lib/library/homeBrowseMode.ts'
import type { HomeManageSessionApi } from './HomeManageSession.tsx'

export function useInUseHomeAppGrid(opts: {
  apps: PocketApp[]
  draft: InUseDraft | null | undefined
  favoriteIds: string[]
  iconOrder: string[]
  locale: 'zh-CN' | 'en'
  searchQuery: string
  searchOpen: boolean
  categoryBrowse: boolean
  pageMeta: {
    pageCount: number
    pageSize: number
  }
  t: (key: string, vars?: Record<string, unknown>) => string
  homeManage: boolean
  manage: HomeManageSessionApi | null
}) {
  const {
    apps,
    draft,
    favoriteIds,
    iconOrder,
    locale,
    searchQuery,
    searchOpen,
    categoryBrowse,
    pageMeta,
    t,
    homeManage,
    manage,
  } = opts

  const browseMode =
    searchOpen && (categoryBrowse || loadHomeBrowseMode() === 'category')
      ? 'category'
      : 'chrono'

  const chronoCells = useMemo(
    () =>
      buildAppScreenCells({
        draft: draft ?? null,
        includeDraft: Boolean(draft),
        apps,
        sort: sortAppsOldestFirst,
      }),
    [apps, draft],
  )

  const categoryGroups = useMemo(
    () =>
      buildCategoryPageGroups({
        apps,
        favoriteIds,
        iconOrder,
        draft: draft ?? null,
        includeDraft: Boolean(draft),
        locale,
      }),
    [apps, draft, favoriteIds, iconOrder, locale],
  )

  const cells = browseMode === 'category'
    ? categoryGroups.flatMap((group) => group.cells)
    : chronoCells

  const cellKey = useMemo(
    () => cells.map((cell) => cell.id).join('|'),
    [cells],
  )

  const visibleCells = useMemo(
    () => filterAppScreenCellsBySearch(cells, searchQuery),
    [cells, searchQuery],
  )

  const visibleGroups = useMemo(() => {
    if (browseMode !== 'category') return null
    const q = normalizeLibrarySearchQuery(searchQuery)
    if (!q) return categoryGroups
    return categoryGroups
      .map((group) => ({
        ...group,
        cells: filterAppScreenCellsBySearch(group.cells, searchQuery),
      }))
      .filter((group) => group.cells.length > 0)
  }, [browseMode, categoryGroups, searchQuery])

  const layoutKey = useMemo(
    () =>
      browseMode === 'category'
        ? (visibleGroups ?? [])
            .map((group) => group.cells.map((cell) => cell.id).join(','))
            .join('|')
        : visibleCells.map((cell) => cell.id).join('|'),
    [browseMode, visibleCells, visibleGroups],
  )

  const pageLabelCopy = useMemo(
    () => ({
      favorite: t('chrome.home.pageFavorite'),
      category: (name: string, n: number) =>
        t('chrome.home.pageLabelCategory', { name, n }),
      chrono: (n: number, total: number) =>
        t('chrome.home.pageLabelChrono', { n, total }),
    }),
    [t],
  )

  const physicalPageLabels = useMemo(() => {
    if (browseMode === 'category') {
      return buildCategoryPhysicalPageLabels(
        visibleGroups ?? [],
        Math.max(1, pageMeta.pageSize),
      ).map((row) => formatHomePhysicalPageLabel(row, pageLabelCopy))
    }
    return buildChronoPhysicalPageLabels(pageMeta.pageCount).map((row) =>
      formatHomePhysicalPageLabel(row, pageLabelCopy),
    )
  }, [
    browseMode,
    pageLabelCopy,
    pageMeta.pageCount,
    pageMeta.pageSize,
    visibleGroups,
  ])

  const categoryPageTabs = useMemo(() => {
    if (browseMode !== 'category') return []
    return buildCategoryPageTabs(
      visibleGroups ?? [],
      Math.max(1, pageMeta.pageSize),
    )
  }, [browseMode, pageMeta.pageSize, visibleGroups])

  const hasSearchQuery = Boolean(normalizeLibrarySearchQuery(searchQuery))

  const categoryBrowseEmpty =
    browseMode === 'category' &&
    apps.length > 0 &&
    cells.length === 0 &&
    !draft

  const pocketEmpty = cells.length === 0 && !categoryBrowseEmpty

  const organizeGrid = Boolean(homeManage && manage?.showChrome)

  const managePagerCells = useMemo(() => {
    if (!organizeGrid || !manage) return null
    return buildAppScreenCells({
      draft: draft ?? null,
      includeDraft: !manage.showArchived && Boolean(draft),
      apps: manage.gridApps,
      sort: sortAppsOldestFirst,
    })
  }, [organizeGrid, manage, draft])

  const pagerCells = managePagerCells ?? visibleCells

  const pagerGroups =
    organizeGrid
      ? null
      : browseMode === 'category' && visibleGroups
        ? categoryGroupCells(visibleGroups)
        : null

  return {
    browseMode,
    cells,
    cellKey,
    visibleCells,
    visibleGroups,
    layoutKey,
    physicalPageLabels,
    categoryPageTabs,
    hasSearchQuery,
    categoryBrowseEmpty,
    pocketEmpty,
    organizeGrid,
    pagerCells,
    pagerGroups,
  }
}