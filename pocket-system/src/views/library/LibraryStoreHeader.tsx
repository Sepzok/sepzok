import { ActionMenu, type ActionMenuItem } from '../../components/ActionMenu'
import { Button } from '../../components/Button'
import { LibraryAppsSearchToggle } from '../../components/LibraryAppsSearch'
import { PageBackButton } from '../../components/PageBackButton'
import { PlusIcon } from '../../components/icons'
import { useT } from '../../lib/i18n/react'

/** 应用库 / 对话列表页顶栏：返回、标题、编辑与搜索、新建。 */
export function LibraryStoreHeader({
  isChats,
  chatsDeleted,
  selectMode,
  showArchived,
  inspectPick,
  busy,
  hasChatRows,
  searchOpen,
  appsSurfaceMoreItems,
  onBack,
  onDone,
  onHideDeleted,
  onEnterEdit,
  onExitEdit,
  onToggleSearch,
  onCreate,
}: {
  isChats: boolean
  chatsDeleted: boolean
  selectMode: boolean
  showArchived: boolean
  inspectPick: boolean
  busy: boolean
  hasChatRows: boolean
  searchOpen: boolean
  appsSurfaceMoreItems: ActionMenuItem[]
  onBack: () => void
  onDone: () => void
  onHideDeleted: () => void
  onEnterEdit: () => void
  onExitEdit: () => void
  onToggleSearch: () => void
  onCreate: () => void
}) {
  const t = useT()
  return (
    <header
      className={`host-page-head host-page-head-back${
        isChats && !selectMode ? ' host-page-head-compose' : ''
      }`}
    >
      <PageBackButton onClick={onBack} />
      <h1 className="host-page-title">
        {t(
          isChats
            ? chatsDeleted
              ? 'library.chats.showDeleted'
              : 'library.chats.title'
            : inspectPick
              ? 'library.inspectPick.title'
              : 'chrome.tab.library',
        )}
      </h1>
      <div className="host-page-head-actions">
        {!isChats && !showArchived && !inspectPick ? (
          <div className="library-apps-done">
            <button
              type="button"
              className="library-apps-done-btn"
              data-testid="library-apps-done"
              onClick={onDone}
            >
              {t('library.apps.done')}
            </button>
          </div>
        ) : null}
        {isChats && chatsDeleted && !selectMode ? (
          <button
            type="button"
            className="host-head-text-btn"
            onClick={onHideDeleted}
          >
            {t('library.chats.hideDeleted')}
          </button>
        ) : null}
        {isChats && !selectMode && !chatsDeleted && hasChatRows ? (
          <button
            type="button"
            className="host-head-text-btn"
            onClick={onEnterEdit}
          >
            {t('library.chats.edit')}
          </button>
        ) : null}
        {selectMode ? (
          isChats ? (
            <button
              type="button"
              className="host-head-text-btn is-done"
              aria-pressed
              onClick={onExitEdit}
            >
              {t('library.chats.done')}
            </button>
          ) : (
            <Button size="sm" variant="ghost" aria-pressed onClick={onExitEdit}>
              {t('library.apps.cancelSelect')}
            </Button>
          )
        ) : null}
        <LibraryAppsSearchToggle open={searchOpen} onToggle={onToggleSearch} />
        {!isChats && !selectMode && !inspectPick ? (
          <ActionMenu
            label={<PlusIcon size={20} />}
            ariaLabel={t('library.toolbar.new')}
            size="sm"
            variant="ghost"
            align="end"
            disabled={busy}
            triggerClassName="action-menu-icon-trigger"
            items={appsSurfaceMoreItems}
          />
        ) : null}
      </div>
      {isChats && !selectMode && !chatsDeleted ? (
        <Button
          variant="primary"
          className="chats-compose"
          data-guide-target="new-chat"
          onClick={onCreate}
        >
          <PlusIcon size={18} />
          {t('library.chats.new')}
        </Button>
      ) : null}
    </header>
  )
}
