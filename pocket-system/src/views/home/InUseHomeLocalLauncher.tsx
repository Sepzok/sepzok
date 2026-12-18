import { AppsIconCell } from '../../components/LibraryAppsIconCell'
import { HomeRemixGallery } from '../../components/HomeRemixGallery'
import { LibraryAppsScreenPager } from '../../components/LibraryAppsScreenPager'
import { PocketEmptyState } from '../../components/PocketEmptyState'
import {
  APP_SCREEN_ICON_SIZE,
  HOME_PAGER_CHROME_H,
  type AppScreenCell,
} from '../../lib/library/appScreenPager.ts'
import type { HomeManageSessionApi } from './HomeManageSession.tsx'
import { shareToneForLocalApp } from './inUseHomeModel.ts'
import type { InUseDraft } from './inUseHomeModel.ts'
import type { PocketApp } from '../../types'
import type { ReactNode } from 'react'

type HomeScreenCell = AppScreenCell<PocketApp>

export function InUseHomeLocalLauncher(props: {
  hasSearchQuery: boolean
  visibleCells: HomeScreenCell[]
  categoryBrowseEmpty: boolean
  pocketEmpty: boolean
  bodyReady: boolean
  onRemix?: (prompt: string, opts?: { name?: string; replayId?: string }) => void
  onCreate?: () => void
  onDiscover?: () => void
  t: (key: string, vars?: Record<string, unknown>) => string
  pagerCells: HomeScreenCell[]
  pagerGroups: HomeScreenCell[][] | null
  layoutKey: string
  browseMode: string
  handoffId: string | null
  hasMineNodes: boolean
  chrome: ReactNode
  minePeerOrigin: string
  setPageMeta: (meta: {
    pageCount: number
    pageIndex: number
    pageSize: number
    setPageIndex: (n: number) => void
  }) => void
  onPaging?: (state: { active: boolean; pageIndex: number }) => void
  homeManage: boolean
  manage: HomeManageSessionApi | null
  handoffActive: boolean
  onOpenDraft?: () => void
  openAppDuringHandoff: (id: string) => void
  draft?: InUseDraft | null
}) {
  const {
    hasSearchQuery,
    visibleCells,
    categoryBrowseEmpty,
    pocketEmpty,
    bodyReady,
    onRemix,
    onCreate,
    onDiscover,
    t,
    pagerCells,
    pagerGroups,
    layoutKey,
    browseMode,
    handoffId,
    hasMineNodes,
    chrome,
    minePeerOrigin,
    setPageMeta,
    onPaging,
    homeManage,
    manage,
    handoffActive,
    onOpenDraft,
    openAppDuringHandoff,
  } = props

  if (hasSearchQuery && visibleCells.length === 0) {
    return bodyReady ? (
      <PocketEmptyState
        title={t('chrome.home.searchEmpty')}
        body={t('chrome.home.searchEmptyBody')}
      />
    ) : (
      <div className="apps-icon-grid" />
    )
  }
  if (categoryBrowseEmpty) {
    return bodyReady ? (
      <PocketEmptyState
        title={t('chrome.home.categoryEmpty')}
        body={t('chrome.home.categoryEmptyBody')}
      />
    ) : (
      <div className="apps-icon-grid" />
    )
  }
  if (pocketEmpty && onRemix) {
    return bodyReady ? (
      <HomeRemixGallery onDiscover={onDiscover} onSame={onRemix} />
    ) : (
      <div className="apps-icon-grid" />
    )
  }
  if (pocketEmpty) {
    return bodyReady ? (
      <PocketEmptyState
        title={t('chrome.empty.home.title')}
        body={t('chrome.empty.home.body')}
        primary={
          onCreate
            ? { label: t('chrome.empty.home.make'), onClick: onCreate }
            : undefined
        }
        secondary={
          onDiscover
            ? { label: t('chrome.empty.home.discover'), onClick: onDiscover }
            : undefined
        }
      />
    ) : (
      <div className="apps-icon-grid" />
    )
  }

  return (
    <LibraryAppsScreenPager<HomeScreenCell>
      surface="home"
      cells={pagerCells}
      pageGroups={pagerGroups}
      layoutKey={layoutKey}
      resetKey={`${browseMode}:${hasSearchQuery ? 'q' : 'all'}`}
      focusCellId={handoffId}
      footerH={hasMineNodes ? 0 : HOME_PAGER_CHROME_H}
      footer={hasMineNodes ? null : chrome}
      onPageMeta={(meta) => {
        if (!minePeerOrigin) setPageMeta(meta)
      }}
      onPaging={minePeerOrigin ? undefined : onPaging}
      renderCell={(cell) => {
        if (cell.kind === 'draft') {
          return (
            <AppsIconCell
              key="draft"
              name={cell.draft.name}
              icon={cell.draft.icon}
              size={APP_SCREEN_ICON_SIZE}
              selectMode={false}
              selected={false}
              glass
              onSelect={() => onOpenDraft?.()}
              onEnterSelect={() => {}}
              onToggleSelect={() => {}}
            />
          )
        }
        const app = cell.app
        const manageSession = homeManage && manage ? manage : null
        return (
          <AppsIconCell
            key={app.id}
            appId={app.id}
            handoff={!manageSession && handoffId === app.id}
            name={app.name}
            icon={app.icon}
            size={APP_SCREEN_ICON_SIZE}
            selectMode={manageSession ? manageSession.selectMode : false}
            selected={
              manageSession ? manageSession.selectedIds.has(app.id) : false
            }
            manage={Boolean(manageSession && !manageSession.selectMode)}
            manageMark={
              manageSession && !manageSession.selectMode ? 'home' : undefined
            }
            glass
            shareTone={shareToneForLocalApp(app)}
            lightApp={app}
            onSelect={() => {
              if (manageSession) {
                manageSession.openSheet(app.id)
                return
              }
              openAppDuringHandoff(app.id)
            }}
            onEnterSelect={() => {
              if (manageSession) {
                manageSession.enterSelect(app.id)
                return
              }
              if (handoffActive) return
              manage?.openSheet(app.id)
            }}
            onLongPressCancel={() => manage?.closeSheet()}
            onToggleSelect={() => {
              if (manageSession) manageSession.toggleSelected(app.id)
            }}
          />
        )
      }}
    />
  )
}