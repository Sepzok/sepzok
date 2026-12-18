import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import {
  HOME_INFO_TIP_KEYS,
  HOME_INFO_TIP_MS,
  pickHomeInfoTipStartIndex,
} from '../lib/home/homeInfoTips.ts'
import {
  buildHomeInfoFacets,
  clampHomeInfoFacetIndex,
  defaultHomeInfoFacetIndex,
  wrapHomeInfoFacetIndex,
  type HomeInfoFacetId,
} from '../lib/home/homeInfoFacets.ts'
import {
  markHomeInfoNoticeRead,
  readLatestHomeInfoNotice,
  subscribeHomeInfoNotices,
  type HomeInfoNotice,
} from '../lib/home/homeInfoNotices.ts'
import type { LinkedInfoChrome } from '../lib/linkedBridge.ts'
import {
  readHomeDeviceDock,
  subscribeHomeDeviceDock,
} from '../lib/home/homeDeviceDock.ts'
import { isHostUiMobile } from '../lib/hostUiKind.ts'
import { useT } from '../lib/i18n/react'
import {
  readMobileInfoChrome,
  subscribeMobileInfoChrome,
} from '../lib/mobile/mobileInfoChrome.ts'
import {
  listStudioSessions,
  readStudioOverlayRevision,
  shouldShowStudioParkedSession,
  sortParkedOverlaySessions,
  studioOverlayStatus,
  subscribeStudioSession,
  type StudioLiveSnapshot,
} from '../lib/studio/session.ts'
import { pulseHostUi } from '../lib/hostUiLane.ts'
import {
  HomeDeviceMenu,
  useHostNodeSurface,
} from '../lib/hostNodeSurfaces.ts'
import { BrowseCategoryIcon, MenuListIcon } from './icons'

export type HomePeerMenuLayoutChrome = {
  layout: 'grid' | 'list'
  onLayoutChange: (layout: 'grid' | 'list') => void
}

interface Props {
  onReturnParked: (appId: string) => void
  /** Shown while home screen swipe is in progress; hides tips / parked. */
  pageLabel?: string | null
  /** When true, and the device button does not own the title, the bar shows
   *  the device title and omits the idle tip. On mobile the button owns the
   *  name, so idle tips use the rest of the row even if this flag is set. */
  hideTips?: boolean
  /** Linked scope: device + discover controls as one info-bar facet. */
  linkedChrome?: LinkedInfoChrome | null
  /** Peer space-menu: list/grid switch on the info bar trailing edge. */
  peerMenuLayout?: HomePeerMenuLayoutChrome | null
  /** Home edit: Done and add, in this bar. The tip yields the row. */
  editActions?: ReactNode | null
}

const SWIPE_PX = 48

function parkedRowsFromStore(): StudioLiveSnapshot[] {
  return sortParkedOverlaySessions(
    listStudioSessions().filter((row) => shouldShowStudioParkedSession(row)),
  )
}

function useHomeInfoTip(active: boolean, standalone: boolean, hasDeviceMenu: boolean): string {
  const t = useT()
  const [index] = useState(() => pickHomeInfoTipStartIndex())
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    // An idle suggestion yields the row after one reading. A tip reached
    // deliberately by swiping between facets must never become a blank page.
    if (!active || !standalone || expired) return
    const id = window.setTimeout(() => setExpired(true), HOME_INFO_TIP_MS)
    return () => window.clearTimeout(id)
  }, [active, standalone, expired])
  if (!active || (standalone && expired)) return ''
  const key = HOME_INFO_TIP_KEYS[index]
  if (key === 'chrome.home.info.tip.scope' && !hasDeviceMenu) {
    return t('chrome.home.info.tip.search')
  }
  return t(key)
}

function parkedIsUrgent(rows: StudioLiveSnapshot[]): boolean {
  return rows.some((row) => {
    const s = studioOverlayStatus(row)
    return s === 'busy' || s === 'ask' || s === 'continue'
  })
}

function PeerMenuLayoutToggle({
  layout,
  onLayoutChange,
}: HomePeerMenuLayoutChrome) {
  const t = useT()
  return (
    <div
      className="host-home-info-layout"
      role="group"
      aria-label={t('chrome.home.menuLayoutAria')}
      data-testid="mine-peer-menu-layout"
    >
      <button
        type="button"
        className="host-home-info-layout-btn"
        data-testid="mine-peer-menu-layout-grid"
        aria-label={t('chrome.home.menuLayoutGrid')}
        aria-pressed={layout === 'grid'}
        onClick={() => {
          pulseHostUi('home_info')
          onLayoutChange('grid')
        }}
      >
        <BrowseCategoryIcon size={16} />
      </button>
      <button
        type="button"
        className="host-home-info-layout-btn"
        data-testid="mine-peer-menu-layout-list"
        aria-label={t('chrome.home.menuLayoutList')}
        aria-pressed={layout === 'list'}
        onClick={() => {
          pulseHostUi('home_info')
          onLayoutChange('list')
        }}
      >
        <MenuListIcon size={16} />
      </button>
    </div>
  )
}

export function HostHomeInfoBar({
  onReturnParked,
  pageLabel = null,
  hideTips = false,
  linkedChrome = null,
  peerMenuLayout = null,
  editActions = null,
}: Props) {
  const t = useT()
  const overlayRev = useSyncExternalStore(
    subscribeStudioSession,
    readStudioOverlayRevision,
    readStudioOverlayRevision,
  )
  const deviceDock = useSyncExternalStore(
    subscribeHomeDeviceDock,
    readHomeDeviceDock,
    () => null,
  )
  const deviceMenu = useHostNodeSurface('HomeDeviceMenu')
  const mobileChrome = useSyncExternalStore(
    subscribeMobileInfoChrome,
    readMobileInfoChrome,
    () => null,
  )
  const showMobileChrome = Boolean(mobileChrome) && isHostUiMobile()
  const [notice, setNotice] = useState<HomeInfoNotice | null>(() =>
    readLatestHomeInfoNotice(),
  )
  useEffect(() => {
    setNotice(readLatestHomeInfoNotice())
    return subscribeHomeInfoNotices(() => {
      setNotice(readLatestHomeInfoNotice())
    })
  }, [])
  useEffect(() => {
    if (!notice || notice.autoDismissMs <= 0) return
    const timer = window.setTimeout(() => {
      markHomeInfoNoticeRead(notice.id)
      setNotice(readLatestHomeInfoNotice())
    }, notice.autoDismissMs)
    return () => window.clearTimeout(timer)
  }, [notice?.id, notice?.autoDismissMs])
  const parked = useMemo(() => {
    void overlayRev
    return parkedRowsFromStore()
  }, [overlayRev])
  const showPageLabel = Boolean(pageLabel?.trim())
  const chipOwnsTitle = Boolean(showMobileChrome && deviceDock)
  const statusLine = (linkedChrome?.subtitle || '').trim()
  const facets = useMemo(
    () =>
      buildHomeInfoFacets({
        hideTips: chipOwnsTitle ? false : hideTips,
        hasParked: parked.length > 0,
        hasLinked: chipOwnsTitle ? false : Boolean(linkedChrome),
        hasNotice: Boolean(notice),
      }),
    [chipOwnsTitle, hideTips, linkedChrome, parked.length, notice],
  )
  const facetsKey = facets.join('|')
  const parkedUrgent = parkedIsUrgent(parked)
  const [facetIndex, setFacetIndex] = useState(0)
  const swipeRef = useRef<{ x: number; y: number; id: number } | null>(null)

  useEffect(() => {
    setFacetIndex(defaultHomeInfoFacetIndex(facets, parkedUrgent))
  }, [facetsKey, parkedUrgent, facets])

  const safeIndex = clampHomeInfoFacetIndex(facetIndex, facets.length)
  const activeFacet: HomeInfoFacetId = facets[safeIndex] ?? 'tips'
  const showIdleTip =
    !editActions && !showPageLabel && activeFacet === 'tips' && !(chipOwnsTitle && statusLine)
  const tip = useHomeInfoTip(
    showIdleTip,
    facets.length === 1,
    Boolean(chipOwnsTitle && deviceMenu),
  )

  const statusLabel = (row: StudioLiveSnapshot) => {
    const status = studioOverlayStatus(row)
    if (status === 'busy') return t('chrome.home.info.parkedBusy')
    if (status === 'ask' || status === 'continue') {
      return t('chrome.home.info.parkedWaiting')
    }
    return t('chrome.home.info.parkedIdle')
  }

  const goFacet = (delta: number) => {
    if (facets.length <= 1) return
    setFacetIndex((i) => wrapHomeInfoFacetIndex(i + delta, facets.length))
  }

  const onPointerDown = (e: ReactPointerEvent) => {
    if (editActions) return
    if (facets.length <= 1 || showPageLabel) return
    swipeRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }

  const onPointerUp = (e: ReactPointerEvent) => {
    const start = swipeRef.current
    swipeRef.current = null
    if (!start || start.id !== e.pointerId || facets.length <= 1) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return
    pulseHostUi('home_info')
    goFacet(dx < 0 ? 1 : -1)
  }

  const dots =
    !showPageLabel && facets.length > 1 ? (
      <div
        className="host-home-info-facet-dots"
        data-testid="home-info-facet-dots"
        aria-hidden
      >
        {facets.map((id, i) => (
          <span
            key={id}
            className={`host-home-info-facet-dot${
              i === safeIndex ? ' is-on' : ''
            }`}
          />
        ))}
      </div>
    ) : null

  let body: ReactNode
  if (showPageLabel) {
    body = (
      <p
        className="host-home-info-page-label"
        aria-live="polite"
        aria-atomic="true"
      >
        {pageLabel}
      </p>
    )
  } else if (activeFacet === 'notice' && notice) {
    body = (
      <button
        type="button"
        className="host-home-info-tip host-home-info-notice"
        data-testid="home-info-notice"
        aria-live="polite"
        aria-atomic="true"
        onClick={() => {
          pulseHostUi('home_info')
          markHomeInfoNoticeRead(notice.id)
          setNotice(readLatestHomeInfoNotice())
        }}
      >
        <span className="host-home-info-tip-mark" aria-hidden>
          {t('chrome.home.info.noticeLabel')}
        </span>
        <span className="host-home-info-tip-text">{notice.text}</span>
      </button>
    )
  } else if (activeFacet === 'parked') {
    body = (
      <div className="host-home-info-parked-list" role="list">
        {parked.map((row) => (
          <button
            key={row.appId}
            type="button"
            role="listitem"
            className="host-home-info-parked-item"
            onClick={() => {
              pulseHostUi('home_info')
              onReturnParked(row.appId)
            }}
          >
            <span className="host-home-info-parked-name">{row.appName}</span>
            <span className="host-home-info-parked-status">
              {statusLabel(row)}
            </span>
          </button>
        ))}
      </div>
    )
  } else if (activeFacet === 'linked' && linkedChrome) {
    const sub = (linkedChrome.subtitle || '').trim()
    body = (
      <div className="host-home-info-linked" data-testid="home-info-linked">
        <div
          className="host-home-info-linked-main host-home-info-linked-main--static"
          data-testid="linked-current-device"
        >
          <span
            className={`host-home-info-linked-copy${
              sub
                ? ' host-home-info-linked-copy--with-sub'
                : ' host-home-info-linked-copy--solo'
            }`}
          >
            <span
              className={`host-home-info-linked-title${
                linkedChrome.titleMono ? ' is-mono' : ''
              }`}
            >
              {linkedChrome.title}
            </span>
            {sub ? (
              <span className="host-home-info-linked-sub">{sub}</span>
            ) : null}
          </span>
        </div>
      </div>
    )
  } else if (chipOwnsTitle && activeFacet === 'tips' && statusLine) {
    body = (
      <div
        className="host-home-info-tip"
        data-testid="home-info-device-status"
      >
        <span className="host-home-info-tip-text">{statusLine}</span>
      </div>
    )
  } else if (tip) {
    body = (
      <div
        className="host-home-info-tip"
        data-testid="home-info-tip"
      >
        <span className="host-home-info-tip-mark" aria-hidden>
          {t('chrome.home.info.tipLabel')}
        </span>
        <span className="host-home-info-tip-text">{tip}</span>
      </div>
    )
  } else {
    body = null
  }

  const devicesLeading =
    showMobileChrome && deviceDock && deviceMenu ? (
      <div className="host-home-info-devices" data-testid="home-info-devices">
        <HomeDeviceMenu
          placement="toolbar"
          rows={deviceDock.rows}
          currentId={deviceDock.currentId}
          pendingProposalCount={deviceDock.pendingProposalCount}
          onSelect={deviceDock.onSelect}
          onRemove={deviceDock.onRemove}
          onOpenProposalInbox={deviceDock.onOpenProposalInbox}
        />
      </div>
    ) : null

  const shellClass = [
    activeFacet === 'linked'
      ? 'host-home-info-tips host-home-info-tips--linked'
      : activeFacet === 'parked'
        ? 'host-home-info-parked'
        : 'host-home-info-tips',
    devicesLeading ? 'host-home-info-shell--with-devices' : '',
    editActions ? 'host-home-info-shell--editing' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className="host-home-info"
      data-testid="home-info-bar"
      data-facet={showPageLabel ? 'page' : activeFacet}
    >
      <div
        className={shellClass}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeRef.current = null
        }}
      >
        {devicesLeading}
        {editActions ? (
          <div className="host-home-info-edit">{editActions}</div>
        ) : (
          <div className="host-home-info-facet-body">{body}</div>
        )}
        {editActions ? null : dots}
        {peerMenuLayout ? (
          <PeerMenuLayoutToggle
            layout={peerMenuLayout.layout}
            onLayoutChange={peerMenuLayout.onLayoutChange}
          />
        ) : null}
      </div>
    </div>
  )
}
