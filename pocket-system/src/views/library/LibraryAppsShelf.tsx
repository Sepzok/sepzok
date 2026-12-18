import { ArchivedSelectionBar } from './ArchivedSelectionBar'
import { useEffect, useState } from 'react'
import { AppIconBadge } from '../../components/AppIconBadge'
import { useHostWorkLayout } from '../../hooks/useHostWorkLayout.ts'
import { Button } from '../../components/Button'
import { LibraryAppsScreenPager } from '../../components/LibraryAppsScreenPager'
import { PocketEmptyState } from '../../components/PocketEmptyState'
import type { ActionMenuItem } from '../../components/ActionMenu'
import { ActionMenu } from '../../components/ActionMenu'
import { MoreDotsIcon } from '../../components/icons'
import { AppsIconCell } from '../../components/LibraryAppsIconCell'
import { LibraryAppDetail } from '../../components/LibraryAppDetail'
import { normalizeCategoryName, uncategorizedLabel } from '../../lib/libraryOrg'
import type { AdvancedInspectTab } from '../../lib/library/advancedInspect.ts'
import {
  appMatchesLibrarySearch,
  normalizeLibrarySearchQuery,
} from '../../lib/library/search.ts'
import {
  APP_SCREEN_ICON_SIZE,
  buildAppScreenCells,
} from '../../lib/library/appScreenPager.ts'
import { sortAppsByIconOrder } from '../../lib/library/iconOrder.ts'
import { useT } from '../../lib/i18n/react'
import { isOfficialBuiltinShelfEnabled } from '../../lib/officialTemplates/channelTemplates.ts'
import { useAppIconPressGesture } from '../../lib/useAppIconPressGesture'
import type { LibraryAppLayout } from '../../lib/library/appLayout.ts'
import type { PocketApp } from '../../types'
import { eatFollowingClick } from '../../lib/eatFollowingClick.ts'
import { AppListRow } from './AppListRow'
import { VirtualHostList } from './VirtualHostList'

/** Matches .host-row min-height + vertical padding for windowed lists. */
const HOST_LIST_ROW_HEIGHT = 72

function formatTime(ts: number): string {
  return new Date(ts).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function initialLetter(text: string): string {
  const ch = text.trim().charAt(0)
  return ch ? ch.toUpperCase() : '?'
}

function LibraryAppRow({
  app,
  archived,
  selectMode,
  selected,
  moreItems,
  onOpen,
  onOpenDetail,
  onEnterSelect,
  onToggleSelect,
}: {
  app: PocketApp
  archived: boolean
  selectMode: boolean
  selected: boolean
  moreItems: ActionMenuItem[]
  onOpen: (id: string) => void
  onOpenDetail?: (appId: string) => void
  onEnterSelect: () => void
  onToggleSelect: () => void
}) {
  const t = useT()
  const press = useAppIconPressGesture({
    enabled: !selectMode,
    onTap: () => {
      if (onOpenDetail) onOpenDetail(app.id)
      else onOpen(app.id)
    },
    onLongPress: onEnterSelect,
  })
  const cat = normalizeCategoryName(app.category)
  const subtitle = `${cat ? `${cat} · ` : ''}${
    app.description?.trim() ||
    (archived && app.archivedAt
      ? t('library.apps.subtitleArchived', {
          time: formatTime(app.archivedAt),
        })
      : t('library.apps.subtitleUpdated', {
          time: formatTime(app.updatedAt),
        }))
  }`

  return (
    <article
      className={`store-row has-main${selectMode ? ' is-selecting' : ''}${selected ? ' is-selected' : ''}`}
    >
      <button
        type="button"
        className="store-row-main"
        aria-pressed={selectMode ? selected : undefined}
        aria-label={
          selectMode
            ? `${t(selected ? 'library.apps.deselect' : 'library.apps.select')} ${app.name}`
            : `${t('library.detail.title')}: ${app.name}`
        }
        onClick={() => {
          if (selectMode) {
            onToggleSelect()
            return
          }
          press.onClick()
        }}
        onContextMenu={press.onContextMenu}
        onPointerDown={press.onPointerDown}
        onPointerMove={press.onPointerMove}
        onPointerUp={press.onPointerUp}
        onPointerLeave={press.onPointerLeave}
        onPointerCancel={press.onPointerCancel}
      >
        {selectMode ? (
          <span
            className={`library-select-toggle${selected ? ' is-on' : ''}`}
            aria-hidden
          >
            {selected ? '✓' : ''}
          </span>
        ) : null}
        <div className="store-row-icon" aria-hidden>
          {app.icon ? (
            <AppIconBadge
              icon={app.icon}
              name={app.name}
              size={56}
              className="store-row-icon-badge"
              lazy
            />
          ) : (
            <span className="store-row-icon-letter">
              {initialLetter(app.name)}
            </span>
          )}
        </div>
        <div className="store-row-body">
          <h3 className="store-row-title">{app.name}</h3>
          <p className="store-row-subtitle">{subtitle}</p>
        </div>
      </button>
      {!selectMode ? (
        <div className="store-row-action">
          <Button size="sm" variant="primary" onClick={() => onOpen(app.id)}>
            {t('library.apps.open')}
          </Button>
          <ActionMenu
            label={<MoreDotsIcon />}
            ariaLabel={t('library.toolbar.more')}
            triggerClassName="action-menu-icon-trigger"
            items={moreItems}
          />
        </div>
      ) : null}
    </article>
  )
}

export type LibraryAppsShelfProps = {
  showingDetail: boolean
  showArchived: boolean
  categoryFilter: string
  setCategoryFilter: (value: string) => void
  categoryNames: string[]
  showCategoryChips: boolean
  detailApp: PocketApp | null
  advancedInspect: boolean
  inspectTab?: AdvancedInspectTab
  appMoreMenuItems: (app: PocketApp, archived: boolean) => ActionMenuItem[]
  onOpen: (id: string, actionId?: string) => void
  onEditApp?: (app: PocketApp) => void
  onCloseDetail?: () => void
  selectMode: boolean
  selectedIds: Set<string>
  setCategoryTargetIds: (ids: string[] | null) => void
  setCategoryDraft: (value: string) => void
  doArchive: (ids: string[]) => void
  doClearListPreview: (ids: string[]) => void
  doRestore: (ids: string[]) => void
  setPurgeIds: (ids: string[] | null) => void
  hasKey: boolean
  onGoSettings: () => void
  onCreate?: () => void
  onNewChat?: () => void
  onDeleteChat?: (ids: string[]) => void
  onGoBuiltin?: () => void
  draft: { id: string; name: string; icon?: PocketApp['icon'] } | null
  draftId?: string | null
  onOpenDraft?: () => void
  filteredApps: PocketApp[]
  searchQuery: string
  setActionAppId: (id: string | null) => void
  onEnterSelect: (id: string) => void
  toggleSelected: (id: string) => void
  exitSelectMode: () => void
  setShowArchived: (value: boolean) => void
  chatsDeleted?: boolean
  deletedChatCount?: number
  onShowDeletedChats?: () => void
  setSelectMode: (value: boolean) => void
  clearSelection: () => void
  activeAppsCount: number
  onOpenDetail?: (appId: string) => void
  staleCopyIds?: Set<string>
  showUpdateHint?: boolean
  onDismissUpdateHint?: () => void
  onFollowOfficialUpdate?: (app: PocketApp) => void
  onCheckOfficialUpdate?: (app: PocketApp) => void
  onRestorePrevious?: (app: PocketApp) => void
  /** Apps page: tap opens the per-app menu instead of the app. */
  manageApps?: boolean
  paneActive?: boolean
  appLayout?: LibraryAppLayout
  inspectPick?: boolean
  onInspectPick?: (appId: string) => void
  /** Apps search full-screen list covers the grid. */
  appsSearchOverlay?: boolean
}

export function LibraryAppsShelf({
  showingDetail,
  showArchived,
  categoryFilter,
  setCategoryFilter,
  categoryNames,
  showCategoryChips,
  detailApp,
  advancedInspect,
  inspectTab,
  appMoreMenuItems,
  onOpen,
  onEditApp,
  onCloseDetail,
  selectMode,
  selectedIds,
  setCategoryTargetIds,
  setCategoryDraft,
  doArchive,
  doClearListPreview,
  doRestore,
  setPurgeIds,
  hasKey,
  onGoSettings,
  onCreate,
  onNewChat,
  onDeleteChat,
  onGoBuiltin,
  draft,
  draftId = null,
  onOpenDraft,
  filteredApps,
  searchQuery,
  setActionAppId,
  onEnterSelect,
  toggleSelected,
  exitSelectMode,
  setShowArchived,
  chatsDeleted = false,
  deletedChatCount = 0,
  onShowDeletedChats,
  setSelectMode,
  clearSelection,
  activeAppsCount,
  onOpenDetail,
  staleCopyIds,
  showUpdateHint = false,
  onDismissUpdateHint,
  onFollowOfficialUpdate,
  onCheckOfficialUpdate,
  onRestorePrevious,
  manageApps = false,
  paneActive = true,
  inspectPick = false,
  onInspectPick,
  appsSearchOverlay = false,
}: LibraryAppsShelfProps) {
  const t = useT()
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null)
  useEffect(() => {
    if (selectMode) setSwipeOpenId(null)
  }, [selectMode])
  useHostWorkLayout('library_shelf', {
    apps: filteredApps.length,
    archived: showArchived,
    detail: showingDetail,
  }, paneActive)
  const hasSearchQuery = Boolean(normalizeLibrarySearchQuery(searchQuery))
  const visibleStaleCount = staleCopyIds
    ? filteredApps.filter((app) => staleCopyIds.has(app.id)).length
    : 0
  const showDraft =
    Boolean(draft) &&
    !onNewChat &&
    !showArchived &&
    !showingDetail &&
    (!hasSearchQuery || appMatchesLibrarySearch({ name: draft?.name }, searchQuery))
  const chatsSurface = Boolean(onNewChat) && !showingDetail
  const showChatsEmpty =
    chatsSurface &&
    !chatsDeleted &&
    !hasSearchQuery &&
    filteredApps.length === 0 &&
    !showDraft &&
    deletedChatCount === 0
  const showChatsDeletedEmpty =
    chatsSurface &&
    chatsDeleted &&
    !hasSearchQuery &&
    filteredApps.length === 0
  const screenCells = buildAppScreenCells({
    draft,
    includeDraft: showDraft,
    apps: filteredApps,
    sort: sortAppsByIconOrder,
  })
  const screenLayoutKey = [
    searchQuery,
    categoryFilter,
    showDraft ? 'draft' : '',
    showUpdateHint ? 'hint' : '',
    selectMode ? `sel:${selectedIds.size}` : '',
  ].join('|')
  const screenResetKey = [
    searchQuery,
    categoryFilter,
    showDraft ? 'draft' : '',
  ].join('|')

  const renderAppRow = (app: PocketApp, archived: boolean) => (
    <LibraryAppRow
      key={app.id}
      app={app}
      archived={archived}
      selectMode={selectMode}
      selected={selectedIds.has(app.id)}
      moreItems={appMoreMenuItems(app, archived)}
      onOpen={onOpen}
      onOpenDetail={onOpenDetail}
      onEnterSelect={() => onEnterSelect(app.id)}
      onToggleSelect={() => toggleSelected(app.id)}
    />
  )

  return (
    <div
      className="library-apps-body"
      inert={!paneActive ? true : undefined}
    >
      {!showArchived && !showingDetail && showCategoryChips ? (
        <div
          className="library-category-chips"
          role="tablist"
          aria-label={t('library.category.aria')}
        >
          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === 'all'}
            className={`library-category-chip${categoryFilter === 'all' ? ' active' : ''}`}
            onClick={() => setCategoryFilter('all')}
          >
            {t('library.category.all')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === 'uncategorized'}
            className={`library-category-chip${categoryFilter === 'uncategorized' ? ' active' : ''}`}
            onClick={() => setCategoryFilter('uncategorized')}
          >
            {uncategorizedLabel()}
          </button>
          {categoryNames.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={categoryFilter === name}
              className={`library-category-chip${categoryFilter === name ? ' active' : ''}`}
              onClick={() => setCategoryFilter(name)}
            >
              {name}
            </button>
          ))}
        </div>
      ) : null}

      {showingDetail ? (
        <div className="store-utility-bar">
          <span className="store-utility-label">
            {t('library.detail.title')}
          </span>
          <div className="store-utility-actions">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onCloseDetail?.()}
            >
              {t('library.detail.back')}
            </Button>
          </div>
        </div>
      ) : null}

      {showArchived && !showingDetail ? (
        <div className="store-utility-bar">
          <span className="store-utility-label">
            {t('library.apps.archivedTitle')}
          </span>
          <div className="store-utility-actions">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setShowArchived(false)
                exitSelectMode()
                setCategoryFilter('all')
              }}
            >
              {t('library.apps.backToApps', { count: activeAppsCount })}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!selectMode && filteredApps.length === 0}
              onClick={() => {
                if (selectMode) exitSelectMode()
                else {
                  setSelectMode(true)
                  clearSelection()
                }
              }}
            >
              {selectMode
                ? t('library.apps.cancelSelect')
                : t('library.apps.multiSelect')}
            </Button>
          </div>
        </div>
      ) : null}

      <section className="store-shelf">
        {showingDetail ? (
          detailApp ? (
            <LibraryAppDetail
              app={detailApp}
              archived={Boolean(detailApp.archivedAt)}
              advanced={advancedInspect}
              inspectTab={inspectTab}
              moreItems={appMoreMenuItems(
                detailApp,
                Boolean(detailApp.archivedAt),
              )}
              onOpen={() => onOpen(detailApp.id)}
              onEdit={
                onEditApp && !detailApp.archivedAt
                  ? () => onEditApp(detailApp)
                  : undefined
              }
              onFollowOfficialUpdate={
                onFollowOfficialUpdate
                  ? () => onFollowOfficialUpdate(detailApp)
                  : undefined
              }
              onCheckOfficialUpdate={
                onCheckOfficialUpdate
                  ? () => onCheckOfficialUpdate(detailApp)
                  : undefined
              }
              onRestorePrevious={
                onRestorePrevious
                  ? () => onRestorePrevious(detailApp)
                  : undefined
              }
              formatTime={formatTime}
            />
          ) : (
            <div className="empty-state compact">
              <p>{t('library.detail.missing')}</p>
              <div className="settings-actions">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onCloseDetail?.()}
                >
                  {t('library.detail.back')}
                </Button>
              </div>
            </div>
          )
        ) : (
          <>
            {showUpdateHint &&
            !selectMode &&
            !showArchived &&
            visibleStaleCount > 0 ? (
              <div className="library-update-hint" role="status">
                <p className="library-update-hint-text">
                  {t('library.apps.updateHint', { count: visibleStaleCount })}
                </p>
                {onDismissUpdateHint ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={onDismissUpdateHint}
                  >
                    {t('library.apps.updateHintDismiss')}
                  </Button>
                ) : null}
              </div>
            ) : null}

            {selectMode && selectedIds.size > 0 && (!showArchived || onDeleteChat) ? (
              <div
                className={`library-batch-bar${onDeleteChat ? ' chats-batch-bar' : ''}`}
              >
                <span>
                  {t('library.batch.selected', { count: selectedIds.size })}
                </span>
                {onDeleteChat ? (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => onDeleteChat([...selectedIds])}
                  >
                    {t('library.chats.delete')}
                  </Button>
                ) : (
                  <>
                    <Button
                      size="sm"
                      onClick={() => {
                        setCategoryTargetIds([...selectedIds])
                        setCategoryDraft('')
                      }}
                    >
                      {t('library.apps.action.setCategory')}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => void doArchive([...selectedIds])}
                    >
                      {t('library.apps.action.archive')}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => void doClearListPreview([...selectedIds])}
                    >
                      {t('library.apps.action.clearListPreview')}
                    </Button>
                  </>
                )}
              </div>
            ) : null}

            {chatsSurface ? (
              <VirtualHostList
                className="host-list host-list-flush library-app-list"
                items={filteredApps}
                rowHeight={HOST_LIST_ROW_HEIGHT}
                getKey={(app) => app.id}
                onPointerDownCapture={(event) => {
                  if (!swipeOpenId) return
                  const row =
                    event.target instanceof Element
                      ? event.target.closest('[data-chat-row-id]')
                      : null
                  if (row?.getAttribute('data-chat-row-id') === swipeOpenId) {
                    return
                  }
                  setSwipeOpenId(null)
                  eatFollowingClick(
                    undefined,
                    event.currentTarget instanceof Element
                      ? event.currentTarget
                      : window,
                  )
                }}
                childrenBefore={
                  <>
                    {showDraft && draft ? (
                      <div className="host-row in-use-draft-row">
                        <button
                          type="button"
                          className="host-row-main"
                          disabled={selectMode}
                          onClick={() => {
                            if (selectMode) return
                            onOpenDraft?.()
                          }}
                        >
                          <AppIconBadge
                            icon={draft.icon}
                            name={draft.name}
                            size={48}
                            className="host-row-icon"
                            lazy
                          />
                          <strong className="host-row-title">{draft.name}</strong>
                          <span className="host-row-time">
                            {t('chrome.inUse.draftBadge')}
                          </span>
                          <p className="host-row-sub">
                            {t('chrome.inUse.draftHint')}
                          </p>
                        </button>
                      </div>
                    ) : null}
                  </>
                }
                renderItem={(app) => (
                  <AppListRow
                    app={app}
                    isDraft={Boolean(draftId) && app.id === draftId}
                    selectMode={selectMode}
                    selected={selectedIds.has(app.id)}
                    swipeOpen={swipeOpenId === app.id}
                    onOpen={(id, actionId) => onOpen(id, actionId)}
                    onManage={
                      inspectPick
                        ? (row) => onInspectPick?.(row.id)
                        : manageApps
                          ? (row) => setActionAppId(row.id)
                          : undefined
                    }
                    onDelete={
                      onDeleteChat && !app.archivedAt
                        ? (row) => onDeleteChat([row.id])
                        : undefined
                    }
                    onSwipeOpenChange={(open) =>
                      setSwipeOpenId(open ? app.id : null)
                    }
                    onEnterSelect={() => onEnterSelect(app.id)}
                    onToggleSelect={() => toggleSelected(app.id)}
                  />
                )}
                childrenAfter={
                  <>
                    {showChatsEmpty ? (
                      <div className="host-empty">
                        <p>{t('library.chats.empty')}</p>
                      </div>
                    ) : null}
                    {showChatsDeletedEmpty ? (
                      <div className="host-empty">
                        <p>{t('library.chats.emptyDeleted')}</p>
                      </div>
                    ) : null}
                    {chatsSurface &&
                    !chatsDeleted &&
                    !selectMode &&
                    !hasSearchQuery &&
                    deletedChatCount > 0 &&
                    onShowDeletedChats ? (
                      <div className="host-row">
                        <button
                          type="button"
                          className="host-row-main"
                          onClick={onShowDeletedChats}
                        >
                          <div className="host-row-body">
                            <div className="host-row-title-line">
                              <span className="host-row-title">
                                {t('library.chats.showDeleted')}
                              </span>
                            </div>
                            <p className="host-row-sub">
                              {t('library.chats.showDeleted.preview', {
                                count: deletedChatCount,
                              })}
                            </p>
                          </div>
                        </button>
                      </div>
                    ) : null}
                  </>
                }
              />
            ) : appsSearchOverlay ? null : filteredApps.length === 0 &&
              !showDraft ? (
              hasSearchQuery ? (
                <div className="empty-state compact">
                  <p>{t('library.apps.emptySearch')}</p>
                </div>
              ) : !showArchived &&
                categoryFilter === 'all' &&
                activeAppsCount === 0 ? (
                <PocketEmptyState
                  title={t('library.apps.emptyTitle')}
                  body={t('library.apps.empty')}
                  lines={[
                    t('library.apps.emptyLine0'),
                    t('library.apps.emptyLine1'),
                    t('library.apps.emptyLine2'),
                  ]}
                  primary={
                    !hasKey
                      ? {
                          label: t('library.apps.configureAi'),
                          onClick: onGoSettings,
                        }
                      : onCreate
                        ? {
                            label: t('library.apps.emptyCreate'),
                            onClick: onCreate,
                          }
                        : undefined
                  }
                  secondary={
                    isOfficialBuiltinShelfEnabled() && onGoBuiltin
                      ? {
                          label: t('library.apps.emptyGoBuiltin'),
                          onClick: onGoBuiltin,
                        }
                      : undefined
                  }
                />
              ) : (
                <div className="empty-state compact">
                  <p>
                    {showArchived
                      ? t('library.apps.emptyArchive')
                      : categoryFilter === 'all'
                        ? t('library.apps.empty')
                        : t('library.apps.emptyCategory')}
                  </p>
                  <div className="settings-actions">
                    {!hasKey && !showArchived ? (
                      <Button variant="primary" onClick={onGoSettings}>
                        {t('library.apps.configureAi')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              )
            ) : showArchived ? (
              <VirtualHostList
                className="store-row-list"
                items={filteredApps}
                rowHeight={HOST_LIST_ROW_HEIGHT}
                getKey={(app) => app.id}
                renderItem={(app) => renderAppRow(app, true)}
              />
            ) : (
              <LibraryAppsScreenPager
                surface="library"
                cells={screenCells}
                layoutKey={screenLayoutKey}
                resetKey={screenResetKey}
                renderCell={(cell) => {
                  if (cell.kind === 'draft') {
                    return (
                      <div className="apps-icon-cell" key="draft">
                        <button
                          type="button"
                          className="apps-icon-hit in-use-draft-row"
                          disabled={selectMode}
                          onClick={() => {
                            if (selectMode) return
                            onOpenDraft?.()
                          }}
                        >
                          <AppIconBadge
                            icon={cell.draft.icon}
                            name={cell.draft.name}
                            size={APP_SCREEN_ICON_SIZE}
                            lazy
                          />
                          <span className="apps-icon-name">
                            {cell.draft.name} · {t('chrome.inUse.draftBadge')}
                          </span>
                        </button>
                      </div>
                    )
                  }
                  const app = cell.app
                  return (
                    <AppsIconCell
                      key={app.id}
                      appId={app.id}
                      name={app.name}
                      icon={app.icon}
                      size={APP_SCREEN_ICON_SIZE}
                      selectMode={selectMode}
                      selected={selectedIds.has(app.id)}
                      manage={manageApps && !inspectPick}
                      updateAvailable={staleCopyIds?.has(app.id) === true}
                      lightApp={app}
                      onSelect={() => {
                        if (inspectPick) {
                          onInspectPick?.(app.id)
                          return
                        }
                        onOpen(app.id)
                      }}
                      onEnterSelect={() => onEnterSelect(app.id)}
                      onToggleSelect={() => toggleSelected(app.id)}
                    />
                  )
                }}
              />
            )}
          </>
        )}
      </section>
      {showArchived && !showingDetail && !chatsSurface && !onDeleteChat && selectMode ? (
        <ArchivedSelectionBar selectedIds={selectedIds} onRestore={doRestore} onPurge={setPurgeIds} />
      ) : null}
    </div>
  )
}
