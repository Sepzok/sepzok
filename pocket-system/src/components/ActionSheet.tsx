import { observeHostLayout } from '../lib/ui/observeHostLayout.ts'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { pushOverlayBack } from '../lib/overlayBack.ts'
import {
  actionGroupIsPriority,
  actionGroupLabel,
  partitionActionItemsByGroup,
} from '../lib/actionMenuGroups.ts'
import {
  splitActionSheetItems,
  type AppsActionSubmenuId,
} from '../lib/appsActionItems.ts'
import type { ActionMenuItem } from './ActionMenu'
import { useT } from '../lib/i18n/react'
import {
  placeNarrowMenu,
  type MenuRect,
} from '../lib/placeNarrowMenu'
import { listHasMoreBelow } from '../lib/scrollOverflowCue.ts'

export type ActionSheetAnchor = MenuRect

interface Props {
  title: string
  items: ActionMenuItem[]
  onClose: () => void
  /** Ignore presses until the opening pointer is released (long-press). */
  lockUntilPointerUp?: boolean
  /** Optional trigger box; otherwise the last apps-icon hit is used. */
  anchor?: ActionSheetAnchor | null
}

let lastAppsIcon: WeakRef<Element> | null = null

function rememberAppsIcon(event: Event) {
  const target = event.target
  const hit = target instanceof Element ? target.closest('.apps-icon-hit') : null
  lastAppsIcon = hit ? new WeakRef(hit) : null
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', rememberAppsIcon, true)
}

function readFocusedIconRect(): MenuRect | null {
  const el = document.activeElement
  if (!(el instanceof HTMLElement)) return null
  const hit = el.closest('.apps-icon-hit')
  if (!hit) return null
  const rect = hit.getBoundingClientRect()
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
  }
}

function submenuHeading(
  items: ActionMenuItem[],
  id: AppsActionSubmenuId,
  t: (key: string) => string,
): string {
  return actionGroupLabel(items) ?? t(`library.apps.group.${id}`)
}

function renderItemButton(
  item: ActionMenuItem,
  extraClass: string,
  onClose: () => void,
) {
  return (
    <button
      key={item.id}
      type="button"
      role="menuitem"
      className={`action-sheet-item${item.danger ? ' is-danger' : ''}${extraClass}`}
      data-testid={item.id ? `action-sheet-item-${item.id}` : undefined}
      disabled={item.disabled}
      onClick={() => {
        onClose()
        item.onClick()
      }}
    >
      {item.leading ? (
        <span className="action-sheet-item-inner">
          <span className="action-sheet-item-leading">{item.leading}</span>
          <span className="action-sheet-item-label">{item.label}</span>
        </span>
      ) : (
        item.label
      )}
    </button>
  )
}

export function ActionSheet({
  title,
  items,
  onClose,
  lockUntilPointerUp = false,
  anchor = null,
}: Props) {
  const t = useT()
  const titleId = useId()
  const listId = useId()
  // Freeze the opener identity, not its coordinates. Submenu taps change focus.
  const opener = useRef(lastAppsIcon?.deref())
  const backdropRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [pointerLocked, setPointerLocked] = useState(lockUntilPointerUp)
  const [openSubmenu, setOpenSubmenu] = useState<AppsActionSubmenuId | null>(
    null,
  )
  const [moreBelow, setMoreBelow] = useState(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(
    () =>
      pushOverlayBack(() => {
        onCloseRef.current()
        return true
      }, 'action-sheet'),
    [],
  )
  useEffect(() => {
    if (!openSubmenu) return
    return pushOverlayBack(() => {
      setOpenSubmenu(null)
      return true
    }, 'action-sheet-submenu')
  }, [openSubmenu])
  const { visible, submenus } = splitActionSheetItems(items)
  const leadItems = visible.filter((item) => !item.danger)
  const dangerItems = visible.filter((item) => item.danger)
  const activeSubmenu = submenus.find((row) => row.id === openSubmenu) ?? null

  useEffect(() => {
    if (!lockUntilPointerUp) {
      setPointerLocked(false)
      return
    }
    setPointerLocked(true)
    const unlock = () => setPointerLocked(false)
    window.addEventListener('pointerup', unlock, true)
    window.addEventListener('pointercancel', unlock, true)
    return () => {
      window.removeEventListener('pointerup', unlock, true)
      window.removeEventListener('pointercancel', unlock, true)
    }
  }, [lockUntilPointerUp])

  useEffect(() => {
    setOpenSubmenu(null)
  }, [title])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (openSubmenu) {
        event.preventDefault()
        setOpenSubmenu(null)
        return
      }
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, openSubmenu])

  useLayoutEffect(() => {
    const panel = panelRef.current
    const backdrop = backdropRef.current
    if (!panel || !backdrop) return

    const place = () => {
      const icon = opener.current
      const trigger = anchor ?? (icon?.isConnected
        ? icon.getBoundingClientRect()
        : readFocusedIconRect())
      if (!trigger) {
        panel.classList.remove('is-anchored')
        panel.style.top = ''
        panel.style.left = ''
        return
      }
      const box = backdrop.getBoundingClientRect()
      const pos = placeNarrowMenu({
        trigger,
        panel: { width: panel.offsetWidth, height: panel.offsetHeight },
        viewport: {
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
        },
      })
      panel.classList.add('is-anchored')
      panel.style.top = `${pos.top}px`
      panel.style.left = `${pos.left}px`
    }

    place()
    // The keyboard can resize the backdrop without resizing the window.
    const bounds = new ResizeObserver(place)
    bounds.observe(backdrop)
    bounds.observe(panel)
    const stopLayout = observeHostLayout(place)
    window.addEventListener('scroll', place, true)
    return () => {
      bounds.disconnect()
      stopLayout()
      window.removeEventListener('scroll', place, true)
    }
  }, [anchor, items, openSubmenu, title])

  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) {
      setMoreBelow(false)
      return
    }

    const sync = () => {
      setMoreBelow(
        listHasMoreBelow(list.scrollTop, list.clientHeight, list.scrollHeight),
      )
    }

    sync()
    list.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => sync())
        : null
    ro?.observe(list)
    return () => {
      list.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
      ro?.disconnect()
    }
  }, [items, openSubmenu, title])

  const sheetTitle = activeSubmenu
    ? submenuHeading(activeSubmenu.items, activeSubmenu.id, t)
    : title

  return (
    <div
      ref={backdropRef}
      className={`action-sheet-backdrop${pointerLocked ? ' is-pointer-locked' : ''}`}
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className="action-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="action-sheet-title" id={titleId}>
          {sheetTitle}
        </h2>
        <div
          className={`action-sheet-list-shell${moreBelow ? ' has-more-below' : ''}`}
        >
          <div
            ref={listRef}
            className="action-sheet-list"
            role="menu"
            id={listId}
          >
            {activeSubmenu ? (
              <>
                <div className="action-sheet-group" role="group">
                  <button
                    type="button"
                    className="action-sheet-item action-sheet-back"
                    onClick={() => setOpenSubmenu(null)}
                  >
                    {t('library.apps.submenu.back')}
                  </button>
                </div>
                {partitionActionItemsByGroup(activeSubmenu.items).map(
                  (group) => {
                    const lead = group[0]
                    if (!lead) return null
                    const heading = actionGroupLabel(group)
                    const showHeading = heading && heading !== sheetTitle
                    return (
                      <div
                        key={`submenu:${activeSubmenu.id}:${lead.id}`}
                        className="action-sheet-group"
                        role="group"
                        aria-label={heading}
                      >
                        {showHeading ? (
                          <p className="action-sheet-group-label">{heading}</p>
                        ) : null}
                        {group.map((item) =>
                          renderItemButton(item, '', onClose),
                        )}
                      </div>
                    )
                  },
                )}
              </>
            ) : (
              <>
                {partitionActionItemsByGroup(leadItems).map((group) => {
                  const lead = group[0]
                  if (!lead) return null
                  const priority = actionGroupIsPriority(group)
                  const heading = actionGroupLabel(group)
                  return (
                    <div
                      key={`${lead.group ?? 'default'}:${lead.id}`}
                      className={`action-sheet-group${priority ? ' is-priority' : ''}`}
                      role="group"
                      aria-label={heading}
                    >
                      {heading ? (
                        <p className="action-sheet-group-label">{heading}</p>
                      ) : null}
                      {group.map((item) =>
                        renderItemButton(
                          item,
                          priority ? ' is-priority' : '',
                          onClose,
                        ),
                      )}
                    </div>
                  )
                })}
                {submenus.length > 0 ? (
                  <div className="action-sheet-group" role="group">
                    {submenus.map((row) => {
                      const heading = submenuHeading(row.items, row.id, t)
                      return (
                        <button
                          key={`submenu-open:${row.id}`}
                          type="button"
                          className="action-sheet-item action-sheet-submenu"
                          aria-haspopup="menu"
                          aria-expanded={false}
                          data-submenu={row.id}
                          onClick={() => setOpenSubmenu(row.id)}
                        >
                          {heading}
                        </button>
                      )
                    })}
                  </div>
                ) : null}
                {partitionActionItemsByGroup(dangerItems).map((group) => {
                  const lead = group[0]
                  if (!lead) return null
                  const heading = actionGroupLabel(group)
                  return (
                    <div
                      key={`${lead.group ?? 'default'}:${lead.id}`}
                      className="action-sheet-group"
                      role="group"
                      aria-label={heading}
                    >
                      {heading ? (
                        <p className="action-sheet-group-label">{heading}</p>
                      ) : null}
                      {group.map((item) =>
                        renderItemButton(item, '', onClose),
                      )}
                    </div>
                  )
                })}
              </>
            )}
          </div>
          {moreBelow ? (
            <p
              className="action-sheet-more-below"
              data-testid="action-sheet-more-below"
              aria-hidden
            >
              <span className="action-sheet-more-below-mark" />
              <span className="action-sheet-more-below-label">
                {t('library.apps.sheet.moreBelow')}
              </span>
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className="action-sheet-cancel"
          onClick={onClose}
        >
          {t('prompts.modal.cancel')}
        </button>
      </div>
    </div>
  )
}
