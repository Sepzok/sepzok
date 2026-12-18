import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { ActionSheet } from '../../components/ActionSheet'
import { useHomeManageSession } from './HomeManageSession'
import {
  exitHomeManage,
  readHomeManage,
  subscribeHomeManage,
} from '../../lib/library/homeManage.ts'
import {
  handleHomeSystemBack,
  registerHomeBackHandler,
} from './homeBack.ts'
import { HomeHoldUnderlay } from '../../components/HomeHoldUnderlay'
import { releaseHomeHoldSheet } from '../../lib/mobile/homeHoldSinkMotion.ts'
import {
  HostHomeInfoBar,
  type HomePeerMenuLayoutChrome,
} from '../../components/HostHomeInfoBar'
import { LinkedHomePanel, type LinkedInfoChrome } from '../../lib/linkedBridge.ts'
import { RemoteProposalInbox } from '../../components/RemoteProposalInbox'
import { useAfterHostPaint } from '../../hooks/useAfterHostPaint.ts'
import { useHostWorkLayout } from '../../hooks/useHostWorkLayout.ts'
import { HOME_PAGER_CHROME_H } from '../../lib/library/appScreenPager.ts'
import {
  listFavoriteAppIds,
  subscribeFavoriteAppIds,
} from '../../lib/library/favoriteApps.ts'
import { listRecentAppIds } from '../../lib/recentApps.ts'
import { HOME_PAGING_LABEL_LINGER_MS } from '../../lib/home/homeInfoTips.ts'
import { isHostUiMobile } from '../../lib/hostUiKind.ts'
import { leaveSessionViewsMobileContext } from '../../lib/sessionViews/mobileSeats.ts'
import {
  hostNodeSurfaceEpoch,
  subscribeHostNodeSurfaces,
} from '../../lib/hostNodeSurfaces.ts'
import type { HomeNodeSnapController } from '../../lib/home/homeNodeSnapScroll.ts'
import { listPendingRemoteProposalsForAuthority } from '../../lib/openApp/remoteProposal.ts'
import {
  homePanePropsFrozen,
  type InUseHomeProps as Props,
} from './inUseHomeModel.ts'
import { saveHomeBrowseMode } from '../../lib/library/homeBrowseMode.ts'
import {
  loadHomeScope,
  subscribeHomeScope,
} from '../../lib/library/homeScope.ts'
import {
  homeTierPresent,
  readHomeDeviceTiers,
  subscribeHomeDeviceTiers,
} from '../../lib/homeDeviceTier.ts'
import { LOCAL_ENV_ID, envIdForHomeScope } from '../../lib/environment/index.ts'
import { peerEnvIdFromOrigin } from '../../lib/meshBridge.ts'
import { mineHomePeerOrigin, type MineDevice } from '../../lib/mineBridge.ts'
import {
  loadIconOrder,
  subscribeIconOrder,
} from '../../lib/library/iconOrder.ts'
import { useT } from '../../lib/i18n/react'
import { getLocale } from '../../lib/i18n/runtime.ts'
import type { PocketApp } from '../../types'
import { useInUseHomeAppGrid } from './useInUseHomeAppGrid.ts'
import { useInUseHomeOpenViaHandoff } from './useInUseHomeOpenViaHandoff.ts'
import { useInUseHomePhoneNav } from './useInUseHomePhoneNav.ts'
import { useInUseHomePeerLifecycle } from './useInUseHomePeerLifecycle.ts'
import { useInUseHomeDeviceDock } from './useInUseHomeDeviceDock.ts'
import { InUseHomeBottomChrome } from './InUseHomeBottomChrome.tsx'
import { InUseHomeLocalLauncher } from './InUseHomeLocalLauncher.tsx'

export const InUseHomeViewBody = memo(function InUseHomeViewBody({
  apps,
  draft,
  onOpenApp,
  onOpenDraft,
  onCreate,
  onDiscover,
  onEnterHomeManage,
  onRemix,
  onEditApp,
  onReturnParked,
  onHostScan,
  onOpenChat,
  onGoSettings,
  paneActive = true,
  bindPhoneNav,
}: Props) {
  const t = useT()
  const deviceRowsEpoch = useSyncExternalStore(
    subscribeHostNodeSurfaces,
    hostNodeSurfaceEpoch,
    () => 0,
  )
  const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
  const bodyReady = useAfterHostPaint('home')
  const homeManage = useSyncExternalStore(
    subscribeHomeManage,
    readHomeManage,
    () => false,
  )
  const manage = useHomeManageSession()
  const [recentOpen, setRecentOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  // Empty results move the footer outside the pager. Restore focus from the
  // owner that survives that change, including when system Back closes search.
  const mobileSearchRef = useRef<HTMLButtonElement>(null)
  const wasSearching = useRef(false)
  useLayoutEffect(() => {
    if (wasSearching.current && !searchOpen && paneActive) {
      mobileSearchRef.current?.focus({ preventScroll: true })
    }
    wasSearching.current = searchOpen
  }, [searchOpen, paneActive])
  const [categoryBrowse, setCategoryBrowse] = useState(false)
  /** Focused mine peer origin under 「我的」 (empty = this device / local). */
  const [minePeerOrigin, setSelectedMinePeerOrigin] = useState('')
  const [minePeers, setMinePeers] = useState<MineDevice[]>([])
  const mineNodesRef = useRef<HTMLDivElement>(null)
  const linkedNodesRef = useRef<HTMLDivElement>(null)
  const mineSnapRef = useRef<HomeNodeSnapController | null>(null)
  const linkedSnapRef = useRef<HomeNodeSnapController | null>(null)
  const pendingMineScrollRef = useRef<number | null>(null)
  const pendingLinkedScrollRef = useRef<number | null>(null)
  const minePeersRef = useRef(minePeers)
  minePeersRef.current = minePeers
  /** Focused paired peer under 「互联」 vertical pages. */
  const [linkedPeerOrigin, setLinkedPeerOrigin] = useState('')
  const [pairedDevices, setPairedDevices] = useState<
    Array<{ origin: string; label: string }>
  >([])
  const pairedDevicesRef = useRef(pairedDevices)
  pairedDevicesRef.current = pairedDevices
  const [offlineOrigins, setOfflineOrigins] = useState<Set<string>>(
    () => new Set(),
  )
  const [pageMeta, setPageMeta] = useState({
    pageCount: 1,
    pageIndex: 0,
    pageSize: 1,
    setPageIndex: (_n: number) => {},
  })
  const [pagingLabel, setPagingLabel] = useState<string | null>(null)
  const [linkedChrome, setLinkedChrome] = useState<LinkedInfoChrome | null>(
    null,
  )
  const [peerMenuLayout, setPeerMenuLayout] =
    useState<HomePeerMenuLayoutChrome | null>(null)
  const [proposalInboxOpen, setProposalInboxOpen] = useState(false)
  const [proposalTick, setProposalTick] = useState(0)
  const [localReplicaOrigin, setLocalReplicaOrigin] = useState('')
  const authorityOrigins = useMemo(
    () => (localReplicaOrigin ? [localReplicaOrigin] : []),
    [localReplicaOrigin],
  )
  const pendingProposalCount = useMemo(() => {
    void proposalTick
    return listPendingRemoteProposalsForAuthority(authorityOrigins).length
  }, [proposalTick, proposalInboxOpen, authorityOrigins])
  const pagingLabelClearRef = useRef<number | null>(null)
  const [handoffId, setHandoffId] = useState<string | null>(null)
  const onOpenAppRef = useRef(onOpenApp)
  onOpenAppRef.current = onOpenApp
  const handoffTimerRef = useRef<number | null>(null)
  const handoffArmedForRef = useRef<string | null>(null)
  const handoffArmedFoundRef = useRef(false)

  const iconOrder = useSyncExternalStore(
    subscribeIconOrder,
    loadIconOrder,
    loadIconOrder,
  )
  const homeScope = useSyncExternalStore(
    subscribeHomeScope,
    loadHomeScope,
    loadHomeScope,
  )
  const deviceTierOn = useSyncExternalStore(
    subscribeHomeDeviceTiers,
    () => homeTierPresent('devices'),
    () => false,
  )
  const linkedTierOn = useSyncExternalStore(
    subscribeHomeDeviceTiers,
    () => homeTierPresent('linked'),
    () => false,
  )
  /** Active Environment id for the current home volume (mine local / peer). */
  const activeEnvId = useMemo(() => {
    if (homeScope === 'mine' && minePeerOrigin) {
      try {
        return envIdForHomeScope('linked', { peerOrigin: minePeerOrigin })
      } catch {
        return LOCAL_ENV_ID
      }
    }
    if (homeScope === 'linked') {
      const peer = linkedPeerOrigin || pairedDevices[0]?.origin || ''
      if (!peer) return LOCAL_ENV_ID
      try {
        return envIdForHomeScope('linked', { peerOrigin: peer })
      } catch {
        return LOCAL_ENV_ID
      }
    }
    try {
      return envIdForHomeScope(homeScope, {
        peerOrigin: pairedDevices[0]?.origin,
      })
    } catch {
      return LOCAL_ENV_ID
    }
  }, [homeScope, minePeerOrigin, linkedPeerOrigin, pairedDevices])
  const favoriteIds = useSyncExternalStore(
    subscribeFavoriteAppIds,
    listFavoriteAppIds,
    listFavoriteAppIds,
  )

  const {
    browseMode,
    cells,
    cellKey,
    visibleCells,
    layoutKey,
    physicalPageLabels,
    categoryPageTabs,
    hasSearchQuery,
    categoryBrowseEmpty,
    pocketEmpty,
    pagerCells,
    pagerGroups,
  } = useInUseHomeAppGrid({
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
  })

  useHostWorkLayout('home_list', {
    apps: apps.length,
    widgets: 0,
    draft: Boolean(draft),
    bodyReady,
  }, paneActive)

  const paneActiveRef = useRef(paneActive)
  paneActiveRef.current = paneActive

  const { openAppDuringHandoff } = useInUseHomeOpenViaHandoff({
    paneActive,
    paneActiveRef,
    homeScope,
    categoryBrowse,
    setCategoryBrowse,
    searchOpen,
    setSearchOpen,
    searchQuery,
    setSearchQuery,
    handoffId,
    setHandoffId,
    visibleCells,
    cellKey,
    pageMeta,
    onOpenApp,
    onOpenAppRef,
    handoffTimerRef,
    handoffArmedForRef,
    handoffArmedFoundRef,
  })

  useInUseHomePhoneNav({
    bindPhoneNav,
    searchOpen,
    searchQuery,
    categoryBrowse,
    recentOpen,
    manage,
    homeScope,
    minePeerOrigin,
    mineSnapRef,
    pageMeta,
    setSearchOpen,
    setSearchQuery,
    setCategoryBrowse,
    setRecentOpen,
    setSelectedMinePeerOrigin,
  })

  useInUseHomePeerLifecycle({
    paneActive,
    homeScope,
    minePeers,
    setMinePeers,
    pairedDevices,
    pairedDevicesRef,
    minePeersRef,
    mineNodesRef,
    linkedNodesRef,
    mineSnapRef,
    linkedSnapRef,
    pendingMineScrollRef,
    pendingLinkedScrollRef,
    setSelectedMinePeerOrigin,
    setLinkedPeerOrigin,
    minePeerOrigin,
    setOfflineOrigins,
    setLocalReplicaOrigin,
  })

  const recentAppsForSheet = useMemo(() => {
    if (!recentOpen) return [] as PocketApp[]
    const byId = new Map(apps.map((row) => [row.id, row]))
    return listRecentAppIds()
      .map((id) => byId.get(id))
      .filter((row): row is PocketApp => Boolean(row))
  }, [recentOpen, apps])

  const handoffActive = Boolean(
    handoffId && cells.some((cell) => cell.kind === 'app' && cell.id === handoffId),
  )

  const clearPagingLabelTimer = () => {
    if (pagingLabelClearRef.current != null) {
      window.clearTimeout(pagingLabelClearRef.current)
      pagingLabelClearRef.current = null
    }
  }

  useEffect(() => () => clearPagingLabelTimer(), [])

  const setCategoryBrowseMode = (on: boolean) => {
    setCategoryBrowse(on)
    saveHomeBrowseMode(on ? 'category' : 'chrono')
    clearPagingLabelTimer()
    setPagingLabel(null)
    pageMeta.setPageIndex(0)
  }

  const showPagingLabel = (pageIndex: number) => {
    clearPagingLabelTimer()
    setPagingLabel(physicalPageLabels[pageIndex] ?? null)
    pagingLabelClearRef.current = window.setTimeout(() => {
      pagingLabelClearRef.current = null
      setPagingLabel(null)
    }, HOME_PAGING_LABEL_LINGER_MS)
  }

  const onPaging = (state: { active: boolean; pageIndex: number }) => {
    if (state.active) {
      clearPagingLabelTimer()
      setPagingLabel(physicalPageLabels[state.pageIndex] ?? null)
      return
    }
    // Finger up: keep the label for linger so it is readable (and capturable).
    showPagingLabel(state.pageIndex)
  }

  const onPageIndex = (pageIndex: number) => {
    pageMeta.setPageIndex(pageIndex)
    // Dot / programmatic jumps share the same top label as swipe.
    showPagingLabel(pageIndex)
  }

  useInUseHomeDeviceDock({
    deviceTierOn,
    deviceRowsEpoch,
    linkedTierOn,
    homeScope,
    minePeerOrigin,
    linkedPeerOrigin,
    pairedDevices,
    offlineOrigins,
    minePeers,
    pendingProposalCount,
    setProposalInboxOpen,
    setPairedDevices,
    setLinkedPeerOrigin,
    setSelectedMinePeerOrigin,
    setMinePeers,
    mineSnapRef,
    linkedSnapRef,
    pendingMineScrollRef,
    pendingLinkedScrollRef,
    pageMeta,
    clearPagingLabelTimer,
    setPagingLabel,
    t,
  })

  const mobileHome = isHostUiMobile()
  // Restore before paint when this pane is shown again. Leaving keeps the
  // instant hide so the exit does not pop the sheet back on screen.
  useLayoutEffect(() => {
    if (paneActive) releaseHomeHoldSheet()
  }, [paneActive])
  useEffect(() => () => releaseHomeHoldSheet(), [])
  useEffect(() => {
    if (!paneActive) exitHomeManage()
  }, [paneActive])
  // Session Views belongs to a focused node. The home page remounts on the
  // local page, and swipes can leave a node; either way no node is focused.
  useEffect(() => {
    if (!paneActive) return
    const onNode =
      homeScope === 'linked' ? Boolean(linkedPeerOrigin) : Boolean(minePeerOrigin)
    if (!onNode) leaveSessionViewsMobileContext()
  }, [paneActive, homeScope, linkedPeerOrigin, minePeerOrigin])
  const setHomeSearchOpen = (open: boolean) => {
    setSearchOpen(open)
    if (!open) setSearchQuery('')
  }
  const homeBackStateRef = useRef({
    searchOpen,
    searchQuery,
    categoryBrowse,
    homeManage,
    manageSelectMode: Boolean(manage?.selectMode),
    exitManageSelectMode: () => manage?.exitSelectMode(),
  })
  homeBackStateRef.current = {
    searchOpen,
    searchQuery,
    categoryBrowse,
    homeManage,
    manageSelectMode: Boolean(manage?.selectMode),
    exitManageSelectMode: () => manage?.exitSelectMode(),
  }
  useEffect(() => {
    if (!paneActive) return
    return registerHomeBackHandler(() =>
      handleHomeSystemBack({
        ...homeBackStateRef.current,
        closeSearch: () => {
          setSearchOpen(false)
          setSearchQuery('')
        },
        closeCategoryBrowse: () => setCategoryBrowse(false),
        exitManage: exitHomeManage,
      }),
    )
  }, [paneActive])
  // When there is no pager the last page metadata still describes the old grid.
  const localGridEmpty =
    (hasSearchQuery && visibleCells.length === 0) || categoryBrowseEmpty || pocketEmpty
  const chrome = (
    <InUseHomeBottomChrome
      appMenuOpen={Boolean(manage?.sheetOpen)}
      mobileSearchRef={mobileSearchRef}
      mobileHome={mobileHome}
      homeScope={homeScope}
      pageMeta={
        localGridEmpty && homeScope === 'mine' && !minePeerOrigin
          ? { ...pageMeta, pageCount: 0 }
          : pageMeta
      }
      onPageIndex={onPageIndex}
      searchQuery={searchQuery}
      setSearchQuery={setSearchQuery}
      searchOpen={searchOpen}
      setHomeSearchOpen={setHomeSearchOpen}
      categoryBrowse={categoryBrowse}
      setCategoryBrowseMode={setCategoryBrowseMode}
      onHostScan={onHostScan}
      onOpenChat={onOpenChat}
      onEnterHomeManage={onEnterHomeManage}
      homeManage={homeManage}
      onCreate={onCreate}
      onDiscover={onDiscover}
    />
  )

  const hasMineNodes = deviceTierOn && minePeers.length > 0
  const activeMinePeer = minePeers.find(
    (d) => mineHomePeerOrigin(d) === minePeerOrigin,
  )
  const mineNodeLabel = minePeerOrigin
    ? activeMinePeer?.name || minePeerOrigin
    : t('chrome.home.mineNodeLocal')

  // Device name lives on the mobile device button. Category words stay in the menu.
  // Idle tips use the rest of that row. Desktop still shows the title here.
  // Pairing transport lives in discover/connect sheets — not the tip bar.
  const mineFocusOffline =
    Boolean(minePeerOrigin) && offlineOrigins.has(minePeerOrigin)
  // Tip subtitle only for offline (vertical swipe still switches peers).
  const mineDeviceChrome: LinkedInfoChrome | null = deviceTierOn
    ? { title: mineNodeLabel,
        ...(hasMineNodes && mineFocusOffline
          ? { subtitle: t('chrome.home.peerOffline') }
          : {}),
      }
    : null

  const localLauncherBody = (
    <InUseHomeLocalLauncher
      hasSearchQuery={hasSearchQuery}
      visibleCells={visibleCells}
      categoryBrowseEmpty={categoryBrowseEmpty}
      pocketEmpty={pocketEmpty}
      bodyReady={bodyReady}
      onRemix={onRemix}
      onCreate={onCreate}
      onDiscover={onDiscover}
      t={t}
      pagerCells={pagerCells}
      pagerGroups={pagerGroups}
      layoutKey={layoutKey}
      browseMode={browseMode}
      handoffId={handoffId}
      hasMineNodes={hasMineNodes}
      chrome={chrome}
      minePeerOrigin={minePeerOrigin}
      setPageMeta={setPageMeta}
      onPaging={onPaging}
      homeManage={homeManage}
      manage={manage}
      handoffActive={handoffActive}
      onOpenDraft={onOpenDraft}
      openAppDuringHandoff={openAppDuringHandoff}
      draft={draft}
    />
  )

  const linkedMode = linkedTierOn && homeScope === 'linked'
  const hasLinkedNodes = pairedDevices.length > 0
  const linkedFocus =
    pairedDevices.find((d) => d.origin === linkedPeerOrigin) ||
    pairedDevices[0]
  const linkedInfoChrome = (() => {
    const base =
      linkedChrome ?? {
        title: linkedFocus?.label || t('chrome.home.notConnected'),
      }
    const focusOrigin = linkedFocus?.origin || ''
    const offline =
      Boolean(focusOrigin) && offlineOrigins.has(focusOrigin)
    if (offline) {
      return { ...base, subtitle: t('chrome.home.peerOffline') }
    }
    if (hasLinkedNodes) {
      return {
        title: base.title,
        ...(base.titleMono ? { titleMono: true } : {}),
      }
    }
    return {
      ...base,
      subtitle: base.subtitle || t('chrome.home.swipeLinkedDevices'),
    }
  })()

  return (
    <div
      className={
        linkedMode
          ? `page host-page in-use-home in-use-home--launcher in-use-home--linked${hasLinkedNodes ? ' in-use-home--linked-nodes' : ''}${homeManage ? ' is-home-manage' : ''}`
          : `page host-page in-use-home in-use-home--launcher${handoffActive ? ' is-handoff-active' : ''}${hasMineNodes ? ' in-use-home--mine-nodes' : ''}${homeManage ? ' is-home-manage' : ''}`
      }
      data-env-id={activeEnvId}
      data-testid="home-env-volume"
      data-mine-node={
        linkedMode ? undefined : minePeerOrigin ? 'peer' : 'local'
      }
      style={{ ['--apps-screen-dots-h' as string]: `${HOME_PAGER_CHROME_H}px` }}
      inert={!paneActive ? true : undefined}
    >
      <div
        className={`home-hold-stack${mobileHome ? ' is-live' : ''}`}
        data-testid="home-hold-stack"
      >
        {mobileHome ? <HomeHoldUnderlay apps={apps} /> : null}
        <div className="home-hold-sheet" data-home-hold-sheet>
      <HostHomeInfoBar
        pageLabel={pagingLabel}
        hideTips={!mobileHome}
        peerMenuLayout={peerMenuLayout}
        linkedChrome={linkedMode ? linkedInfoChrome : mineDeviceChrome}
        editActions={
          homeManage && manage?.showChrome ? manage.chrome : null
        }
        onReturnParked={(appId) => {
          onReturnParked?.(appId)
        }}
      />
      {homeManage && manage?.showChrome ? (
        <div className="home-manage-stack" data-testid="home-manage-stack">
          {manage.categoryChips}
          {manage.batchBar}
        </div>
      ) : !linkedMode &&
        searchOpen &&
        browseMode === 'category' &&
        categoryPageTabs.length > 0 ? (
        <div
          className="library-category-chips home-manage-category-chips"
          role="tablist"
          aria-label={t('library.category.aria')}
          data-testid="home-search-category-chips"
        >
          {categoryPageTabs.map((tab) => {
            const active =
              pageMeta.pageIndex >= tab.startPage &&
              pageMeta.pageIndex < tab.startPage + tab.pageCount
            const label =
              tab.kind === 'favorite'
                ? t('chrome.home.pageFavorite')
                : (tab.name ?? '').trim() || t('library.category.uncategorized')
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                title={label}
                aria-selected={active}
                className={`library-category-chip${active ? ' active' : ''}`}
                onClick={() => onPageIndex(tab.startPage)}
              >
                {label}
              </button>
            )
          })}
        </div>
      ) : null}
      {deviceTierOn
        ? readHomeDeviceTiers().map((tier) => {
            const Tier = tier.Tier
            return <Tier key={tier.id} />
          })
        : null}
      {linkedMode ? (
        <>
        <div
          className={
            hasLinkedNodes ? 'linked-home-shell-chrome' : 'linked-home-body'
          }
        >
          <LinkedHomePanel
            chromeOnly={hasLinkedNodes}
            sheetHost
            focusPeerOrigin={linkedFocus?.origin}
            focusPeerLabel={linkedFocus?.label}
            onOpenApp={onOpenApp}
            onEditApp={(id) => {
              const app = apps.find((row) => row.id === id)
              if (app) onEditApp?.(app)
            }}
            onPairedPeersChange={setPairedDevices}
            onPageMeta={hasLinkedNodes ? undefined : setPageMeta}
            onInfoChrome={setLinkedChrome}
            onPeerMenuLayout={setPeerMenuLayout}
          />
        </div>
        {hasLinkedNodes ? (
          <>
            <div
              ref={linkedNodesRef}
              className="mine-home-nodes"
              data-testid="linked-home-nodes"
            >
              {pairedDevices.map((device) => {
                const origin = device.origin
                const envId = peerEnvIdFromOrigin(origin)
                const active = linkedPeerOrigin === origin
                return (
                  <section
                    key={origin}
                    className="mine-home-node"
                    data-testid={`linked-home-node`}
                    data-env-id={envId}
                    data-linked-peer-origin={origin}
                    aria-label={device.label}
                  >
                    <LinkedHomePanel
                      mineNodeOrigin={origin}
                      active={active}
                      onOpenApp={onOpenApp}
                      onEditApp={(id) => {
                        const app = apps.find((row) => row.id === id)
                        if (app) onEditApp?.(app)
                      }}
                      onCreate={onCreate}
                      onDiscover={onDiscover}
                      onGoSettings={
                        onGoSettings ? () => onGoSettings('root') : undefined
                      }
                      onPageMeta={
                        active
                          ? (meta) => {
                              setPageMeta(meta)
                            }
                          : undefined
                      }
                      onPeerMenuLayout={
                        active ? setPeerMenuLayout : undefined
                      }
                    />
                  </section>
                )
              })}
            </div>
          </>
        ) : null}
        <div
          className="apps-screen-dots apps-screen-dots--chrome"
          style={{ ['--apps-screen-dots-h' as string]: `${HOME_PAGER_CHROME_H}px` }}
        >
          {chrome}
        </div>
        </>
      ) : (
        <>
      {hasMineNodes ? (
        <>
          <div
            ref={mineNodesRef}
            className="mine-home-nodes"
            data-testid="mine-home-nodes"
          >
            <section
              className="mine-home-node"
              data-testid="mine-home-node-local"
              data-env-id={LOCAL_ENV_ID}
              aria-label={t('chrome.home.mineNodeLocal')}
            >
              {localLauncherBody}
            </section>
            {minePeers.map((device) => {
              const origin = mineHomePeerOrigin(device)
              const envId = peerEnvIdFromOrigin(origin)
              const active = minePeerOrigin === origin
              return (
                <section
                  key={device.deviceId}
                  className="mine-home-node"
                  data-testid={`mine-home-node-${device.deviceId}`}
                  data-env-id={envId}
                  data-mine-peer-origin={origin}
                  aria-label={device.name}
                >
                  <LinkedHomePanel
                    mineNodeOrigin={origin}
                    active={active}
                    onOpenApp={onOpenApp}
                    onEditApp={(id) => {
                      const app = apps.find((row) => row.id === id)
                      if (app) onEditApp?.(app)
                    }}
                    onCreate={onCreate}
                    onDiscover={onDiscover}
                    onGoSettings={
                      onGoSettings ? () => onGoSettings('root') : undefined
                    }
                    onPageMeta={
                      active
                        ? (meta) => {
                            setPageMeta(meta)
                          }
                        : undefined
                    }
                    onPeerMenuLayout={
                      active ? setPeerMenuLayout : undefined
                    }
                  />
                </section>
              )
            })}
          </div>
          <div
            className={`apps-screen-dots apps-screen-dots--chrome${
              pocketEmpty ? ' home-empty-scope-chrome' : ''
            }`}
            style={
              pocketEmpty
                ? undefined
                : { ['--apps-screen-dots-h' as string]: `${HOME_PAGER_CHROME_H}px` }
            }
            data-testid={pocketEmpty ? 'home-empty-scope-chrome' : undefined}
          >
            {chrome}
          </div>
        </>
      ) : (
        <>
          {localLauncherBody}
          {localGridEmpty ? (
            bodyReady ? (
              <div
                className={`apps-screen-dots apps-screen-dots--chrome${
                  pocketEmpty ? ' home-empty-scope-chrome' : ''
                }`}
                style={
                  pocketEmpty
                    ? undefined
                    : {
                        ['--apps-screen-dots-h' as string]: `${HOME_PAGER_CHROME_H}px`,
                      }
                }
                data-testid={pocketEmpty ? 'home-empty-scope-chrome' : undefined}
              >
                {chrome}
              </div>
            ) : null
          ) : null}
        </>
      )}

      {linkedTierOn ? (
        <div
          className="linked-home-shell-chrome"
          data-testid="home-linked-sheet-host"
        >
          <LinkedHomePanel
            chromeOnly
            sheetHost
            onPairedPeersChange={setPairedDevices}
          />
        </div>
      ) : null}

      {recentOpen ? (
        <ActionSheet
          title={t('chrome.nav.recentApps')}
          onClose={() => setRecentOpen(false)}
          items={
            recentAppsForSheet.length === 0
              ? [
                  {
                    id: 'recent-empty',
                    label: t('chrome.nav.recentEmpty'),
                    onClick: () => setRecentOpen(false),
                  },
                ]
              : recentAppsForSheet.map((app) => ({
                  id: `recent-${app.id}`,
                  label: app.name,
                  onClick: () => {
                    setRecentOpen(false)
                    onOpenApp(app.id)
                  },
                }))
          }
        />
      ) : null}
        </>
      )}
      <RemoteProposalInbox
        open={proposalInboxOpen}
        authorityOrigins={authorityOrigins}
        onClose={() => {
          setProposalInboxOpen(false)
          setProposalTick((n) => n + 1)
        }}
        onAccepted={() => setProposalTick((n) => n + 1)}
      />
      {manage ? manage.overlays : null}
        </div>
      </div>
    </div>
  )
}, homePanePropsFrozen)
