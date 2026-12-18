import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { AppIconBadge } from '../../components/AppIconBadge'
import { AppsIconCell } from '../../components/LibraryAppsIconCell'
import { eatFollowingClick } from '../../lib/eatFollowingClick.ts'
import { beginHostUi, endHostUi } from '../../lib/hostUiLane.ts'
import { pushOverlayBack } from '../../lib/overlayBack.ts'
import { useT } from '../../lib/i18n/react'
import {
  APP_SCREEN_FALLBACK_ROWS,
  APP_SCREEN_ICON_SIZE,
  appScreenPageSize,
  buildAppScreenCells,
  peekHomeAppScreenPageSize,
} from '../../lib/library/appScreenPager.ts'
import {
  cellsWithSqueezeHole,
  padIconOrderSlots,
  resolveRepositionHit,
  saveIconOrderAfterPlace,
  sortAppsByIconOrder,
} from '../../lib/library/iconOrder.ts'
import type { PocketApp } from '../../types'
import { LibraryAppsScreenPager } from '../../components/LibraryAppsScreenPager'

const DRAG_THRESHOLD_PX = 8

type Props = {
  app: PocketApp
  apps: PocketApp[]
  draft?: { id: string; name: string; icon?: PocketApp['icon'] } | null
  onClose: () => void
}

type DragState = {
  x: number
  y: number
  insert: number | null
}

function hitInsertIndex(
  clientX: number,
  clientY: number,
  remainingCount: number,
): number | null {
  const el = document.elementFromPoint(clientX, clientY)
  if (!(el instanceof Element)) return null
  const hit = el.closest('[data-reposition-kind]')
  if (!(hit instanceof HTMLElement)) return null
  const pane = hit.closest('.apps-screen-pane')
  const paneSide =
    pane instanceof HTMLElement ? pane.getAttribute('data-side') : null
  const rect = hit.getBoundingClientRect()
  const fractionX = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5
  return resolveRepositionHit({
    paneSide,
    kind: hit.getAttribute('data-reposition-kind') || '',
    appIndex: Number(hit.getAttribute('data-reposition-index') || '0'),
    remainingCount,
    fractionX,
  })
}

export function IconRepositionOverlay({ app, apps, draft = null, onClose }: Props) {
  const t = useT()
  const parkedId = app.id
  const remaining = useMemo(
    () => sortAppsByIconOrder(apps.filter((row) => row.id !== parkedId)),
    [apps, parkedId],
  )
  const pageSize =
    peekHomeAppScreenPageSize() ?? appScreenPageSize(APP_SCREEN_FALLBACK_ROWS)
  const originPage = useMemo(() => {
    const ordered = sortAppsByIconOrder(apps)
    const at = ordered.findIndex((row) => row.id === parkedId)
    if (at < 0) return 0
    return Math.trunc(at / Math.max(1, pageSize))
  }, [apps, parkedId, pageSize])

  const packed = useMemo(
    () =>
      buildAppScreenCells({
        draft,
        includeDraft: Boolean(draft),
        apps: remaining,
        sort: sortAppsByIconOrder,
      }),
    [draft, remaining],
  )
  const remainingCount = remaining.length
  const remainingCountRef = useRef(remainingCount)
  remainingCountRef.current = remainingCount
  const [drag, setDrag] = useState<DragState | null>(null)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    moved: boolean
    held: boolean
  } | null>(null)
  const cells = useMemo(() => {
    if (drag?.insert != null) {
      return cellsWithSqueezeHole(packed, drag.insert, pageSize)
    }
    return padIconOrderSlots(packed, pageSize)
  }, [packed, pageSize, drag?.insert])
  const layoutKey = cells.map((cell) => cell.id).join('|')

  useEffect(() => {
    return pushOverlayBack(() => {
      onClose()
      return true
    }, 'icon-reposition')
  }, [onClose])

  useEffect(() => {
    return () => {
      if (dragRef.current?.held) endHostUi('icon-reposition')
      dragRef.current = null
    }
  }, [])

  const placeAt = (index: number) => {
    if (!saveIconOrderAfterPlace(apps, parkedId, index)) return
    onClose()
  }

  const releaseLane = () => {
    const session = dragRef.current
    if (!session?.held) return
    session.held = false
    endHostUi('icon-reposition')
  }

  const finishDrag = (clientX: number, clientY: number, moved: boolean) => {
    const insert = moved
      ? hitInsertIndex(clientX, clientY, remainingCountRef.current)
      : null
    releaseLane()
    dragRef.current = null
    setDrag(null)
    if (insert == null) return
    eatFollowingClick()
    placeAt(insert)
  }

  const onParkedPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      held: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onParkedPointerMove = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const session = dragRef.current
    if (!session || event.pointerId !== session.pointerId) return
    const dx = event.clientX - session.startX
    const dy = event.clientY - session.startY
    if (!session.moved) {
      if (dx * dx + dy * dy < DRAG_THRESHOLD_PX * DRAG_THRESHOLD_PX) return
      session.moved = true
      if (!session.held) {
        session.held = true
        beginHostUi('icon-reposition')
      }
    }
    event.preventDefault()
    setDrag({
      x: event.clientX,
      y: event.clientY,
      insert: hitInsertIndex(
        event.clientX,
        event.clientY,
        remainingCountRef.current,
      ),
    })
  }

  const onParkedPointerUp = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const session = dragRef.current
    if (!session || event.pointerId !== session.pointerId) return
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      /* already released */
    }
    finishDrag(event.clientX, event.clientY, session.moved)
  }

  const onParkedPointerCancel = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const session = dragRef.current
    if (!session || event.pointerId !== session.pointerId) return
    releaseLane()
    dragRef.current = null
    setDrag(null)
  }

  const emptyPlace = (index: number) => () => {
    if (dragRef.current) return
    placeAt(index)
  }

  return (
    <div className="page host-page icon-reposition">
      <div className="icon-reposition-head">
        <button
          type="button"
          className="icon-reposition-cancel"
          onClick={onClose}
        >
          {t('chrome.common.cancel')}
        </button>
      </div>
      <LibraryAppsScreenPager
        surface="reposition"
        cells={cells}
        layoutKey={layoutKey}
        resetKey="icon-reposition"
        lockPageSize={pageSize}
        initialPageIndex={originPage}
        renderCell={(cell) => {
          if (cell.kind === 'slot' || cell.kind === 'hole') {
            const index = cell.kind === 'hole' ? cell.index : remainingCount
            return (
              <button
                key={cell.id}
                type="button"
                className="icon-reposition-slot"
                data-reposition-kind={cell.kind}
                data-reposition-index={index}
                aria-label={t('library.apps.reposition.slot')}
                onClick={emptyPlace(index)}
              />
            )
          }
          if (cell.kind === 'draft') {
            return (
              <div
                key="draft"
                className="icon-reposition-hit"
                data-reposition-kind="draft"
                data-reposition-index={remainingCount}
              >
                <AppsIconCell
                  name={cell.draft.name}
                  icon={cell.draft.icon}
                  size={APP_SCREEN_ICON_SIZE}
                  selectMode={false}
                  selected={false}
                  disabled
                  onSelect={() => {}}
                  onEnterSelect={() => {}}
                  onToggleSelect={() => {}}
                />
              </div>
            )
          }
          const row = cell.app
          const index = remaining.findIndex((item) => item.id === row.id)
          return (
            <div
              key={row.id}
              className="icon-reposition-hit"
              data-reposition-kind="app"
              data-reposition-index={index < 0 ? remainingCount : index}
            >
              <AppsIconCell
                appId={row.id}
                name={row.name}
                icon={row.icon}
                size={APP_SCREEN_ICON_SIZE}
                selectMode={false}
                selected={false}
                onSelect={() => {}}
                onEnterSelect={() => {}}
                onToggleSelect={() => {}}
              />
            </div>
          )
        }}
      />
      <div
        className="icon-reposition-tray"
        aria-label={t('library.apps.reposition.tray')}
      >
        <div
          className={`apps-icon-cell icon-reposition-parked${drag ? ' is-dragging' : ''}`}
        >
          <button
            type="button"
            className="apps-icon-hit"
            aria-label={app.name}
            onPointerDown={onParkedPointerDown}
            onPointerMove={onParkedPointerMove}
            onPointerUp={onParkedPointerUp}
            onPointerCancel={onParkedPointerCancel}
          >
            <span className="apps-icon-badge-wrap">
              <AppIconBadge
                icon={app.icon}
                name={app.name}
                size={APP_SCREEN_ICON_SIZE}
              />
            </span>
            <span className="apps-icon-name">{app.name}</span>
          </button>
        </div>
      </div>
      {drag ? (
        <div
          className="icon-reposition-ghost"
          style={{ left: drag.x, top: drag.y }}
          aria-hidden
        >
          <div className="apps-icon-cell">
            <span className="apps-icon-badge-wrap">
              <AppIconBadge
                icon={app.icon}
                name={app.name}
                size={APP_SCREEN_ICON_SIZE}
              />
            </span>
            <span className="apps-icon-name">{app.name}</span>
          </div>
        </div>
      ) : null}
    </div>
  )
}
