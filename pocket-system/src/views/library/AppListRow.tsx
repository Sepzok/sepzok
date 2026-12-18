import { memo } from 'react'
import { ActionMenu } from '../../components/ActionMenu'
import { AppIconBadge } from '../../components/AppIconBadge'
import { AppNewDot } from '../../components/AppNewDot'
import { MoreDotsIcon } from '../../components/icons'
import { isNewLightApp } from '../../lib/library/newAppMark.ts'
import { isTrialApp } from '../../lib/officialTemplates/trial.ts'
import { useT } from '../../lib/i18n/react'
import { CHAT_SWIPE_ACTION_WIDTH } from '../../lib/library/chatListGesture.ts'
import { isArchived } from '../../lib/libraryOrg'
import { homeListSubtitle, homeListTime } from '../../lib/listPreview'
import { useChatRowSwipe } from '../../lib/useChatRowSwipe.ts'
import { useAppIconPressGesture } from '../../lib/useAppIconPressGesture'
import type { PocketApp } from '../../types'

function formatRecent(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
}

export const AppListRow = memo(function AppListRow({
  app,
  isDraft = false,
  selectMode = false,
  selected = false,
  swipeOpen = false,
  onOpen,
  onManage,
  onDelete,
  onSwipeOpenChange,
  onEnterSelect,
  onToggleSelect,
}: {
  app: PocketApp
  isDraft?: boolean
  selectMode?: boolean
  selected?: boolean
  swipeOpen?: boolean
  onOpen: (id: string, actionId?: string) => void
  onManage?: (app: PocketApp) => void
  onDelete?: (app: PocketApp) => void
  onSwipeOpenChange?: (open: boolean) => void
  onEnterSelect?: () => void
  onToggleSelect?: () => void
}) {
  const t = useT()
  const press = useAppIconPressGesture({
    enabled: Boolean(onEnterSelect) && !selectMode,
    onTap: () => {
      if (swipeOpen) {
        onSwipeOpenChange?.(false)
        return
      }
      onOpen(app.id)
    },
    onLongPress: () => {
      if (onEnterSelect) {
        onEnterSelect()
        return
      }
      onManage?.(app)
    },
  })
  const swipeEnabled = Boolean(onDelete) && !selectMode
  const swipe = useChatRowSwipe(swipeEnabled, swipeOpen, (open) =>
    onSwipeOpenChange?.(open),
  )
  const actions = app.quickActions ?? []
  const previewAt = app.conversation?.at || homeListTime(app)
  const time = previewAt ?? app.updatedAt
  const subtitle =
    app.conversation?.preview?.trim() ||
    homeListSubtitle(app, t('chrome.inUse.openHint'))
  const title = isArchived(app)
    ? app.name.trim()
      ? t('library.chats.appDeleted', { name: app.name.trim() })
      : t('library.chats.appDeletedUnknown')
    : app.name
  const showNewAppDot =
    !isDraft && !isArchived(app) && !isTrialApp(app) && isNewLightApp(app)
  const rowClass = [
    'host-row',
    !swipeEnabled && (actions.length || (onManage && !selectMode))
      ? 'has-actions'
      : '',
    selected ? 'is-selected' : '',
    swipeEnabled ? 'host-row-swipe' : '',
    swipe.dragging ? 'is-swiping-x' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const main = (
    <button
      type="button"
      className="host-row-main"
      aria-label={
        showNewAppDot ? `${title}，${t('library.apps.newAppAria')}` : undefined
      }
      aria-pressed={selectMode ? selected : undefined}
      {...(selectMode
        ? {}
        : {
            onContextMenu: press.onContextMenu,
            onPointerDown: (event) => {
              swipe.onPointerDown(event)
              press.onPointerDown(event)
            },
            onPointerMove: (event) => {
              press.onPointerMove(event)
              if (swipe.onPointerMove(event) === 'x') press.onPointerCancel()
            },
            onPointerUp: (event) => {
              swipe.onPointerUp(event)
              press.onPointerUp(event)
            },
            onPointerLeave: press.onPointerLeave,
            onPointerCancel: (event) => {
              swipe.onPointerCancel(event)
              press.onPointerCancel(event)
            },
          })}
      onClick={() => {
        if (selectMode) {
          onToggleSelect?.()
          return
        }
        press.onClick()
      }}
    >
      {selectMode ? (
        <span
          className={`library-select-toggle host-row-select${selected ? ' is-on' : ''}`}
          aria-hidden
        >
          {selected ? '✓' : ''}
        </span>
      ) : null}
      <span className="host-row-icon-wrap">
        <AppIconBadge
          icon={app.icon}
          name={app.name}
          size={48}
          className="host-row-icon"
          lazy
        />
        {showNewAppDot ? (
          <AppNewDot label={t('library.apps.newAppBadge')} />
        ) : null}
      </span>
      <div className="host-row-body">
        <div className="host-row-title-line">
          <span className="host-row-title">{title}</span>
          {isDraft ? (
            <span className="host-row-time">{t('chrome.inUse.draftBadge')}</span>
          ) : (
            <time className="host-row-time" dateTime={new Date(time).toISOString()}>
              {formatRecent(time)}
            </time>
          )}
        </div>
        <p className="host-row-sub">{subtitle}</p>
      </div>
    </button>
  )

  return (
    <article
      className={rowClass}
      data-chat-row-id={app.id}
      data-swipe-open={swipeOpen ? 'true' : undefined}
    >
      {swipeEnabled ? (
        <div
          className="host-row-swipe-track"
          style={{
            transform: `translateX(${swipe.offset}px)`,
            ['--swipe-action-width' as string]: `${CHAT_SWIPE_ACTION_WIDTH}px`,
          }}
        >
          {main}
          <button
            type="button"
            className="host-row-swipe-delete"
            aria-label={`${t('library.chats.delete')} ${app.name}`}
            onClick={() => onDelete?.(app)}
          >
            {t('library.chats.delete')}
          </button>
        </div>
      ) : (
        main
      )}
      {onManage && !selectMode ? (
        <div className="host-row-actions" aria-hidden>
          <span className="host-row-manage-more">
            <MoreDotsIcon size={18} />
          </span>
        </div>
      ) : actions.length && !selectMode && !swipeEnabled ? (
        <div className="host-row-actions">
          <ActionMenu
            label={<MoreDotsIcon size={18} />}
            ariaLabel={t('chrome.inUse.actionsAria', { name: app.name })}
            size="sm"
            variant="ghost"
            align="end"
            triggerClassName="host-row-more"
            items={actions.map((action) => ({
              id: action.id,
              label: action.label,
              onClick: () => onOpen(app.id, action.id),
            }))}
          />
        </div>
      ) : null}
    </article>
  )
})
