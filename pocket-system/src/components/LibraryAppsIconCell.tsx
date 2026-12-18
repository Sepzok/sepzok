import { AppIconBadge } from './AppIconBadge'
import { AppNewDot } from './AppNewDot'
import { MoreDotsIcon } from './icons'
import { APP_SCREEN_ICON_SIZE } from '../lib/library/appScreenPager.ts'
import { isNewLightApp } from '../lib/library/newAppMark.ts'
import { isTrialApp } from '../lib/officialTemplates/trial.ts'
import { useAppIconPressGesture } from '../lib/useAppIconPressGesture'
import { useT } from '../lib/i18n/react'
import type { PocketApp } from '../types'

/** Idle chrome only for partial「我的」share. Default / peer grids stay unmarked. */
export type AppsIconShareTone = 'mine-peers'

export type AppsIconCellProps = {
  name: string
  icon?: PocketApp['icon']
  appId?: string
  handoff?: boolean
  selectMode: boolean
  selected: boolean
  manage?: boolean
  /**
   * Home launcher edit: keep the icon clear. The library menu badge reads as a
   * notification on wallpaper and collides with the edit row.
   */
  manageMark?: 'home'
  updateAvailable?: boolean
  disabled?: boolean
  /** Home wallpaper: translucent plate. Lists keep the solid tile. */
  glass?: boolean
  /** Shared launcher tile. Home, manage, and reposition pass the same size. */
  size?: number
  /** Quiet under-icon mark for non-default share scope. */
  shareTone?: AppsIconShareTone | null
  /** When set, may show the never-opened dot for user light apps. */
  lightApp?: Pick<
    PocketApp,
    'openCount' | 'archivedAt' | 'role' | 'presetId' | 'origin' | 'id'
  > | null
  onSelect: () => void
  onEnterSelect: () => void
  /** Slide after the menu opened — swipe wins, same as a system launcher. */
  onLongPressCancel?: () => void
  onToggleSelect: () => void
}

export function AppsIconCell({
  name,
  icon,
  appId,
  handoff = false,
  selectMode,
  selected,
  manage = false,
  manageMark,
  updateAvailable = false,
  disabled = false,
  glass = false,
  size = APP_SCREEN_ICON_SIZE,
  shareTone = null,
  lightApp = null,
  onSelect,
  onEnterSelect,
  onLongPressCancel,
  onToggleSelect,
}: AppsIconCellProps) {
  const t = useT()
  const press = useAppIconPressGesture({
    enabled: !selectMode && !disabled && !handoff,
    onTap: () => {
      if (disabled) return
      if (selectMode) {
        onToggleSelect()
        return
      }
      onSelect()
    },
    onLongPress: onEnterSelect,
    longPressOptions: { onRevoke: onLongPressCancel },
  })
  const updateLabel = t('library.apps.updateAvailableAria')
  const newAppAria = t('library.apps.newAppAria')
  const newAppBadge = t('library.apps.newAppBadge')
  const showShareMark = shareTone === 'mine-peers'
  const showNewAppDot =
    lightApp != null &&
    !isTrialApp(lightApp) &&
    isNewLightApp(lightApp) &&
    !selectMode &&
    !(manage && manageMark !== 'home')
  const ariaLabelParts = [name]
  if (showNewAppDot) ariaLabelParts.push(newAppAria)
  if (updateAvailable) ariaLabelParts.push(updateLabel)
  const ariaLabel = ariaLabelParts.join('，')
  return (
    <div
      className={`apps-icon-cell${selected ? ' is-selected' : ''}${selectMode ? ' is-selecting' : ''}${handoff ? ' is-handoff' : ''}${manage && manageMark === 'home' ? ' is-home-edit' : ''}`}
      data-app-id={appId}
      data-share-tone={showShareMark ? 'mine-peers' : undefined}
    >
      <button
        type="button"
        className={`apps-icon-hit${press.pressVisualClass ? ` ${press.pressVisualClass}` : ''}`}
        disabled={disabled}
        aria-pressed={selectMode ? selected : undefined}
        aria-label={ariaLabel}
        title={showShareMark ? t('chrome.home.shareMarkMinePeers') : undefined}
        onClick={press.onClick}
        onContextMenu={press.onContextMenu}
        onPointerDown={press.onPointerDown}
        onPointerMove={press.onPointerMove}
        onPointerUp={press.onPointerUp}
        onPointerLeave={press.onPointerLeave}
        onPointerCancel={press.onPointerCancel}
      >
        <span className="apps-icon-badge-wrap">
          <AppIconBadge icon={icon} name={name} size={size} lazy glass={glass} />
          {showNewAppDot ? <AppNewDot label={newAppBadge} /> : null}
          {selectMode ? (
            <span
              className={`apps-icon-check${selected ? ' is-on' : ''}`}
              aria-hidden
            >
              {selected ? '✓' : ''}
            </span>
          ) : manage && manageMark !== 'home' ? (
            <span className="apps-icon-more" aria-hidden>
              <MoreDotsIcon size={14} />
            </span>
          ) : updateAvailable ? (
            <span className="apps-icon-update" aria-hidden>
              {t('library.apps.updateAvailableBadge')}
            </span>
          ) : null}
        </span>
        {showShareMark ? (
          <span className="apps-icon-share-mark" aria-hidden />
        ) : null}
        <span className="apps-icon-name">{name}</span>
      </button>
    </div>
  )
}
