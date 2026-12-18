import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AppsIconCell } from '../../../../src/components/LibraryAppsIconCell'
import { HostToast } from '../../../../src/components/HostToast'
import { Modal } from '../../../../src/components/Modal'
import { openHostAppSettings } from '../../../../src/lib/hostPermissions.ts'
import {
  ensureDiscoverBleTransport,
  type DiscoverBleGuide,
} from '../../../../src/lib/replicaBridge.ts'
import { useLinkedSheetScrollOverflow } from '../../../../src/lib/ui/useLinkedSheetScrollOverflow.ts'
import { SettingsActionRow } from '../../../../src/components/SettingsActionRow'
import { LibraryAppsScreenPager } from '../../../../src/components/LibraryAppsScreenPager'
import type { LinkedHomePanelProps } from '../../../../src/lib/linkedBridge.ts'
import {
  consumeLinkedConnectOtherRequest,
  subscribeLinkedConnectOther,
} from '../home/linkedConnectIntent.ts'
import {
  consumeLinkedDiscoverSelfRequest,
  subscribeLinkedDiscoverSelf,
} from '../home/linkedDiscoverSelfIntent.ts'
import { pickAutoLinkedPeer } from '../home/pickAutoLinkedPeer.ts'
import { acquirePeerLinkPolling, beginPendingPair, cancelPendingPair, claimPeerLinkDialogs, clearNeedSameNetwork, consumeJustPaired, dismissSameNetworkModal, kickPeerLinkRefresh, noteNeedSameNetwork, openSameNetworkModal, publishPeerLinkAvailable, publishPeerLinkStatus, showSameNetworkModal, usePeerLinkSnapshot } from '../../../../src/lib/mineBridge.ts'
import { connectScannedPeer } from '../../../../src/lib/mineBridge.ts'
import { useT } from '../../../../src/lib/i18n/react'
import { isDshDesktopLinkedHostBoot } from '../../../../src/lib/dshDesktopBoot.ts'
import { APP_SCREEN_ICON_SIZE } from '../../../../src/lib/library/appScreenPager.ts'
import { saveHomeScope } from '../../../../src/lib/library/homeScope.ts'
import { pushPocketView } from '../../../../src/lib/navHistory.ts'
import { pushOverlayBack } from '../../../../src/lib/overlayBack.ts'
import { DEFAULT_APP_PLACEHOLDER_ICON } from '../../../../src/components/AppIconBadge'
import { afterUiPaint } from '../../../../src/lib/replicaBridge.ts'
import { listScopeCache } from '../../../../src/lib/mineBridge.ts'
import {
  connectReplicaPeer,
  ensureReplicaStarted,
  fetchPeerCatalog,
  fetchReplicaStatus,
  forgetReplicaPeer,
  isOpenAppReplicaAvailable,
  isReplicaSameNetworkError,
  probeReplicaPeer,
  probeWebReplicaSidecar,
  pushReplicaLanOrigins,
  requestReplicaPair,
  setReplicaDiscoverChannels,
  setReplicaExposed,
  startShareLan,
  stopShareLan,
  type PeerCatalogApp,
  type ReplicaPeer,
  yieldToUi,
} from '../../../../src/lib/replicaBridge.ts'
import {
  isLinkedDiscoverSessionActive,
  lanOnlyDiscoverChannels,
  openSessionDiscoverChannels,
} from '../home/linkedDiscoverSession.ts'
import { DeviceRemoveConfirm } from '../../../../src/components/DeviceRemoveConfirm'
import type { AppIcon } from '../../../../src/types'
import { getMineDevice, isMineDeviceId, isMinePeerOrigin, pushMineSharedPackages, startMineClaimRequest } from '../../../../src/lib/mineBridge.ts'
import { pickFriendlyDeviceName } from '../../../../src/lib/replicaBridge.ts'
import {
  MineJoinConfirmModal,
  MinePeerMenuGrid,
  type MineJoinConfirmTarget,
} from '../../../../src/lib/hostNodeSurfaces.ts'
import { LinkedDiscoverSelfSheet } from './LinkedDiscoverSelfSheet'
import { LinkedConnectSheet } from './LinkedConnectSheet'
import { useLinkedPeerAppOpen } from './useLinkedPeerAppOpen'
import { useLinkedPeerSpaceMenu } from './useLinkedPeerSpaceMenu'
import { useLinkedInfoChrome } from './useLinkedInfoChrome'
import { normalizePeerOrigin } from './linkedHomePanelShared'
import { resolveHostScanAction } from '../../../../src/lib/hostScan.ts'
import { hostScanQr } from '../../../../src/lib/runtime/hostQrScan.ts'
import '../../../../src/styles/mine-connect-scan.css'
export type { LinkedPageMeta } from '../../../../src/lib/linkedBridge.ts'


function synthMineNodePeer(origin: string, label?: string): ReplicaPeer {
  const o = normalizePeerOrigin(origin)
  const name = String(label || '').trim() || o
  return {
    origin: o,
    label: name,
    displayName: name,
    anonymousId: '',
    shortCode: '',
    paired: true,
    autoConnect: true,
    affinity: 'none',
    lastAlignAt: null,
  }
}

type CatalogCell = {
  id: string
  name: string
  icon?: AppIcon
  /** Live catalog row when peer is connected; cache-only when offline. */
  app: PeerCatalogApp
  fromCacheOnly?: boolean
  /** Peer origin for cache-only / offline rows (disambiguates packageKey). */
  peerId?: string
}

/**
 * DSH Linked host when web replica sidecar / native bridge is unavailable.
 * Failure is visible here; do not treat “open Sepzok Desktop” as the web-base done state.
 */
function DshLinkedNeedDesktopPanel() {
  const t = useT()

  return (
    <div
      className="linked-home-panel"
      data-testid="dsh-linked-need-desktop"
      style={{ padding: '12px 16px 24px' }}
    >
      <p className="linked-home-empty linked-home-empty--block">
        {t('dsh.linked.needDesktop')}
      </p>
      <button
        type="button"
        className="intl-first-setup-skip"
        data-testid="dsh-linked-leave-home"
        style={{ marginTop: 8 }}
        onClick={() => saveHomeScope('mine')}
      >
        {t('chrome.intlSetup.leaveHome')}
      </button>
    </div>
  )
}

export function LinkedHomePanel({
  deviceFilter,
  mineNodeOrigin,
  chromeOnly = false,
  sheetHost = false,
  focusPeerOrigin = '',
  focusPeerLabel = '',
  active = true,
  onOpenApp,
  onEditApp,
  onCreate,
  onDiscover,
  onGoSettings,
  onMessage,
  onError,
  onPairedPeersChange,
  onPageMeta,
  onInfoChrome,
  onPeerMenuLayout,
}: LinkedHomePanelProps) {
  const t = useT()
  const mineNode = Boolean(normalizePeerOrigin(mineNodeOrigin || ''))
  const pinnedOrigin = normalizePeerOrigin(mineNodeOrigin || deviceFilter || '')
  const link = usePeerLinkSnapshot()
  const available = link.available
  const status = link.status
  const [busyOrigin, setBusyOrigin] = useState('')
  const pendingCode = link.pendingPair
  const [sheetOpen, setSheetOpen] = useState(false)
  const [discoverSelfOpen, setDiscoverSelfOpen] = useState(false)
  const [catalogPeer, setCatalogPeer] = useState<ReplicaPeer | null>(null)
  const [catalog, setCatalog] = useState<PeerCatalogApp[]>([])
  const [openTierApp, setOpenTierApp] = useState<PeerCatalogApp | null>(null)
  const [openBusy, setOpenBusy] = useState(false)
  const [overwriteTarget, setOverwriteTarget] = useState<{
    app: PeerCatalogApp
    peerOrigin: string
  } | null>(null)
  const [promoteTarget, setPromoteTarget] = useState<PeerCatalogApp | null>(null)
  const [promotePeerId, setPromotePeerId] = useState('')
  const [mineJoinTarget, setMineJoinTarget] =
    useState<MineJoinConfirmTarget | null>(null)
  const [mineJoinBusy, setMineJoinBusy] = useState(false)
  const [connectScanBusy, setConnectScanBusy] = useState(false)
  const [cacheRev, setCacheRev] = useState(0)
  /** Modal open: paired but LAN unreachable (share-network sheet). */
  const shareNeedPeer = link.sameNetworkModalPeer
  /** Sticky entry peer after auto prompt dismissed / already shown once. */
  const shareLanNeedPeer = link.needSameNetworkPeer
  const dialogId = useId()
  const isDialogOwner = link.dialogOwner === dialogId
  const scanAbortRef = useRef<AbortController | null>(null)
  const [shareBusy, setShareBusy] = useState(false)
  const [sheetToast, setSheetToast] = useState('')
  const [sheetToastError, setSheetToastError] = useState('')
  /** Paired peer whose trust settings are expanded (one at a time). */
  const [expandedPeerOrigin, setExpandedPeerOrigin] = useState('')
  const [forgetTarget, setForgetTarget] = useState<ReplicaPeer | null>(null)
  const openBusyRef = useRef(false)
  /** Bumps when connect/discover session effect re-runs; stale arm must not expose. */
  const discoverSessionGenRef = useRef(0)
  /** Last auto-engage attempt (origin + time) so offline can retry without spam. */
  const engagedAttemptRef = useRef<{ origin: string; at: number }>({
    origin: '',
    at: 0,
  })

  const reportMessage = useCallback(
    (msg: string) => {
      onMessage?.(msg)
      if (!onMessage) setSheetToast(msg)
    },
    [onMessage],
  )
  const reportError = useCallback(
    (msg: string) => {
      onError?.(msg)
      if (!onError) setSheetToastError(msg)
    },
    [onError],
  )

  const [offlineOrigins, setOfflineOrigins] = useState<Set<string>>(
    () => new Set(),
  )
  const [officialListTick, setOfficialListTick] = useState(0)

  const [bleGuide, setBleGuide] = useState<DiscoverBleGuide | null>(null)
  const connectSheetScrollRef = useRef<HTMLDivElement | null>(null)
  useLinkedSheetScrollOverflow(connectSheetScrollRef, sheetOpen)

  useEffect(() => {
    if (!sheetOpen || !status?.peers) return
    const peers = status.peers
    let cancelled = false
    void (async () => {
      const next = new Set<string>()
      for (const peer of peers) {
        if (cancelled) return
        if (!peer.paired) continue
        // Yield between peers so Options / taps are not queued behind probes.
        await yieldToUi()
        if (cancelled) return
        let reachable = false
        try {
          reachable = await probeReplicaPeer(peer.origin)
        } catch {
          reachable = false
        }
        if (!reachable) next.add(peer.origin)
      }
      if (!cancelled) setOfflineOrigins(next)
    })()
    return () => {
      cancelled = true
    }
  }, [sheetOpen, status?.peers])

  const bumpCache = useCallback(() => {
    setCacheRev((n) => n + 1)
  }, [])

  const loadCatalog = useCallback(
    async (peer: ReplicaPeer) => {
      if (!peer.paired) return
      try {
        const apps = await fetchPeerCatalog(peer.origin)
        setCatalogPeer(peer)
        setCatalog(apps)
        setSheetOpen(false)
      } catch (err) {
        // Still pin the peer so offline scope cache for this origin can show.
        setCatalogPeer(peer)
        setCatalog([])
        const hasCache = listScopeCache('peer', peer.origin).length > 0
        if (!hasCache) {
          onError?.(err instanceof Error ? err.message : String(err))
        }
      }
    },
    [onError],
  )

  /**
   * Home → Linked: connect bonded peer and show its apps (no second Connect).
   * Returns false when LAN is unreachable. Auto path opens share-LAN modal
   * once per origin; sticky entry stays until probe succeeds.
   */
  const engageBoundPeer = useCallback(
    async (
      peer: ReplicaPeer,
      opts?: { userInitiated?: boolean },
    ): Promise<boolean> => {
      if (!peer.paired) return false
      engagedAttemptRef.current = { origin: peer.origin, at: Date.now() }
      const userInitiated = Boolean(opts?.userInitiated)
      const noteShareLanNeed = () => {
        noteNeedSameNetwork(peer, { userInitiated })
      }
      try {
        let reachable = false
        try {
          // User tap: fresh probe. Auto engage: cached so Options stays responsive.
          reachable = await probeReplicaPeer(peer.origin, {
            fresh: userInitiated,
          })
        } catch {
          reachable = false
        }
        if (!reachable) {
          noteShareLanNeed()
          return false
        }
        clearNeedSameNetwork(peer.origin)
        await connectReplicaPeer(peer.origin)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (isReplicaSameNetworkError(msg)) {
          noteShareLanNeed()
          return false
        }
        // Offline / align failed — still try catalog / cache below.
      }
      void loadCatalog(peer)
      if (isMinePeerOrigin(peer.origin)) {
        void pushMineSharedPackages({ peerOrigin: peer.origin }).then(() => {
          void loadCatalog(peer)
        })
      }
      return true
    },
    [loadCatalog],
  )

  /** User / action refresh: one shared tick (resets backoff). */
  const refresh = useCallback(async () => {
    try {
      await kickPeerLinkRefresh()
    } catch (err) {
      onError?.(err instanceof Error ? err.message : String(err))
    }
  }, [onError])

  useEffect(() => {
    const prio = (sheetHost ? 2 : 0) + (active ? 1 : 0)
    return claimPeerLinkDialogs(dialogId, prio)
  }, [active, dialogId, sheetHost])

  // Fresh status → keep the open catalog peer current.
  useEffect(() => {
    if (!status) return
    setCatalogPeer((prev) => {
      if (!prev) return prev
      const live = status.peers.find((p) => p.origin === prev.origin)
      return live?.paired ? live : prev
    })
  }, [status])

  // Listable other-peer list for the host chrome.
  useEffect(() => {
    if (!status || !onPairedPeersChange) return
    const listable = new Set(link.listable)
    onPairedPeersChange(
      status.peers
        .filter((p) => {
          if (!p.paired) return false
          const deviceId = p.anonymousId || p.origin
          if (deviceId && isMineDeviceId(deviceId)) return false
          if (isMinePeerOrigin(p.origin)) return false
          return listable.has(normalizePeerOrigin(p.origin))
        })
        .map((p) => ({ origin: p.origin, label: p.label })),
    )
  }, [link.listable, onPairedPeersChange, status])

  // Pair request answered: offer 加入我的设备 first (owner only), then connect and pull apps.
  useEffect(() => {
    if (!isDialogOwner || !link.justPaired) return
    const justPaired = consumeJustPaired()
    if (!justPaired) return
    void (async () => {
      try {
        const joinId = String(
          justPaired.anonymousId || justPaired.origin || '',
        ).trim()
        if (joinId && !isMineDeviceId(joinId)) {
          setSheetOpen(false)
          setMineJoinTarget({
            deviceId: joinId,
            suggestedName: pickFriendlyDeviceName({
              candidates: [
                justPaired.displayName,
                justPaired.shortCode,
                justPaired.label,
              ],
              rejectIds: [joinId, justPaired.anonymousId, justPaired.origin],
              skipShortCode: true,
            }),
            origin: justPaired.origin,
            anonymousId: justPaired.anonymousId || undefined,
          })
        }
        await engageBoundPeer(justPaired)
      } catch (err) {
        onError?.(err instanceof Error ? err.message : String(err))
      }
    })()
  }, [engageBoundPeer, isDialogOwner, link.justPaired, onError])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      // Native bridge first; else Vite/DSH web sidecar (/__sepzok_replica).
      let ok = isOpenAppReplicaAvailable()
      if (!ok) {
        ok = await probeWebReplicaSidecar()
      }
      if (cancelled) return
      publishPeerLinkAvailable(ok)
      if (!ok) return
      try {
        const st = await ensureReplicaStarted()
        if (!cancelled) publishPeerLinkStatus(st)
      } catch (err) {
        if (!cancelled) {
          onError?.(err instanceof Error ? err.message : String(err))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [onError])

  // One shared scheduler (backoff, waits for lists_ready); faster while the sheet is open.
  useEffect(() => {
    if (!active || available !== true) return
    return acquirePeerLinkPolling({ fast: sheetOpen })
  }, [active, available, sheetOpen])

  const peers = useMemo(() => {
    const list = status?.peers ?? []
    const filter = pinnedOrigin || normalizePeerOrigin(deviceFilter || '')
    if (!filter) return list
    return list.filter(
      (p) => normalizePeerOrigin(p.origin) === filter,
    )
  }, [deviceFilter, pinnedOrigin, status?.peers])

  // Bound peer(s): switching to Linked engages them and shows apps (no sheet).
  // Mine/Linked node: always pin origin — synthesize a paired peer when not in replica status.
  // chromeOnly host: vertical node pages own engage; do not compete for catalogPeer.
  useEffect(() => {
    if (!active || chromeOnly) return
    let target: ReplicaPeer | null = null
    if (mineNode && pinnedOrigin) {
      const live = peers.find(
        (p) => normalizePeerOrigin(p.origin) === pinnedOrigin && p.paired,
      )
      target = live ?? synthMineNodePeer(pinnedOrigin)
    } else if (status) {
      target = pickAutoLinkedPeer(peers, deviceFilter)
    }
    if (!target) return
    const liveReady =
      catalogPeer?.origin === target.origin && catalog.length > 0
    if (liveReady) return
    const last = engagedAttemptRef.current
    const sameOrigin = last.origin === target.origin
    const cool = Date.now() - last.at < 8000
    if (sameOrigin && cool) return
    void engageBoundPeer(target)
  }, [
    active,
    catalog,
    catalogPeer?.origin,
    chromeOnly,
    deviceFilter,
    engageBoundPeer,
    mineNode,
    peers,
    pinnedOrigin,
    status,
  ])

  const promptShareLanForPeer = useCallback(
    (peer: ReplicaPeer) => {
      showSameNetworkModal(peer)
    },
    [],
  )

  const onConnect = async (peer: ReplicaPeer) => {
    setBusyOrigin(peer.origin)
    try {
      if (peer.paired) {
        const ok = await engageBoundPeer(peer, { userInitiated: true })
        if (ok) {
          onMessage?.(t('library.runStore.connected', { name: peer.label }))
        }
        await refresh()
        return
      }
      let reachable = false
      try {
        reachable = await probeReplicaPeer(peer.origin, { fresh: true })
      } catch {
        reachable = false
      }
      if (!reachable) {
        promptShareLanForPeer(peer)
        return
      }
      const { pairCode } = await requestReplicaPair(peer.origin)
      beginPendingPair({
        origin: peer.origin,
        label: peer.shortCode || peer.label,
        code: pairCode || '------',
      })
      onMessage?.(t('library.runStore.waitingAllow'))
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (isReplicaSameNetworkError(msg)) {
        promptShareLanForPeer(peer)
      } else {
        onError?.(msg)
      }
    } finally {
      setBusyOrigin('')
    }
  }

  const onShareLanStartLocal = useCallback(async () => {
    if (shareBusy) return
    setShareBusy(true)
    try {
      const creds = await startShareLan()
      onMessage?.(
        t('library.runStore.shareLanOpened', {
          ssid: creds.ssid || '—',
        }),
      )
      await pushReplicaLanOrigins()
      await refresh()
    } catch (err) {
      onError?.(err instanceof Error ? err.message : String(err))
    } finally {
      setShareBusy(false)
    }
  }, [onError, onMessage, refresh, shareBusy, t])

  const onShareLanRetry = useCallback(async () => {
    const peer = shareNeedPeer
    if (!peer) return
    try {
      await pushReplicaLanOrigins()
      const st = await fetchReplicaStatus()
      publishPeerLinkStatus(st)
      if (!peer.paired) {
        // Scanned but not yet paired: run the same scan flow again.
        const out = await connectScannedPeer({
          origin: peer.origin,
          anonymousId: peer.anonymousId || undefined,
          suggestedName: peer.displayName || undefined,
        })
        if (out.kind === 'paired') {
          await engageBoundPeer(out.peer, { userInitiated: true })
        } else if (out.kind === 'pairRequested') {
          dismissSameNetworkModal()
          setSheetOpen(false)
          reportMessage(t('library.runStore.waitingAllow'))
        }
        return
      }
      await engageBoundPeer(peer, { userInitiated: true })
    } catch (err) {
      onError?.(err instanceof Error ? err.message : String(err))
    }
  }, [engageBoundPeer, onError, reportMessage, shareNeedPeer, t])

  const forgetPeerNow = async (peer: ReplicaPeer) => {
    try {
      await forgetReplicaPeer(peer.origin)
      if (
        engagedAttemptRef.current.origin ===
        peer.origin
      ) {
        engagedAttemptRef.current = {
          origin: '',
          at: 0,
        }
      }
      clearNeedSameNetwork(peer.origin)
      if (catalogPeer?.origin === peer.origin) {
        setCatalogPeer(null)
        setCatalog([])
      }
      await refresh()
    } catch (err) {
      onError?.(
        err instanceof Error
          ? err.message
          : String(err),
      )
    }
  }

  const onConnectScan = useCallback(async () => {
    if (connectScanBusy) return
    setConnectScanBusy(true)
    const ctl = new AbortController()
    scanAbortRef.current = ctl
    try {
      const result = await hostScanQr()
      if (result.cancelled || !result.rawValue) return
      const action = resolveHostScanAction(result.rawValue, [])
      if (action.kind !== 'mineDevice') {
        reportError(t('chrome.home.scanUnknown'))
        return
      }
      const origin = normalizePeerOrigin(action.draft.origin || '')
      if (!origin) {
        reportError(t('chrome.home.scanNeedOrigin'))
        return
      }
      const out = await connectScannedPeer(
        { ...action.draft, origin },
        { signal: ctl.signal },
      )
      switch (out.kind) {
        case 'cancelled':
          return
        case 'timeout':
        case 'unreachable':
          return
        case 'paired': {
          const ok = await engageBoundPeer(out.peer, { userInitiated: true })
          if (ok) {
            reportMessage(
              t('library.runStore.connected', {
                name: out.peer.label || action.draft.suggestedName || origin,
              }),
            )
            void loadCatalog(out.peer)
          }
          await refresh()
          return
        }
        case 'pairRequested':
          setSheetOpen(false)
          reportMessage(t('library.runStore.waitingAllow'))
          return
      }
    } catch (err) {
      reportError(err instanceof Error ? err.message : String(err))
    } finally {
      if (scanAbortRef.current === ctl) scanAbortRef.current = null
      setConnectScanBusy(false)
    }
  }, [
    connectScanBusy,
    engageBoundPeer,
    loadCatalog,
    refresh,
    reportError,
    reportMessage,
    t,
  ])

  useEffect(
    () => () => {
      scanAbortRef.current?.abort()
    },
    [],
  )

  const {
    onOpenPeerApp,
    onSendProposal,
    onPromoteToLocal,
    openPeerData,
  } = useLinkedPeerAppOpen({
    catalogPeer,
    openTierApp,
    promotePeerId,
    openBusyRef,
    bumpCache,
    setOpenTierApp,
    setOverwriteTarget,
    setOpenBusy,
    setPromoteTarget,
    setPromotePeerId,
    onOpenApp,
    onEditApp,
    onMessage,
    onError,
  })

  useEffect(() => {
    if (!sheetHost || mineNode) return
    const tryOpen = () => {
      if (!consumeLinkedConnectOtherRequest()) return
      dismissSameNetworkModal()
      setMineJoinTarget(null)
      cancelPendingPair()
      // Do not reject incoming pair offers — scanned node must still confirm.
      setDiscoverSelfOpen(false)
      setSheetOpen(true)
    }
    tryOpen()
    return subscribeLinkedConnectOther(tryOpen)
  }, [mineNode, sheetHost])

  useEffect(() => {
    if (!sheetHost || mineNode) return
    const tryOpen = () => {
      if (!consumeLinkedDiscoverSelfRequest()) return
      dismissSameNetworkModal()
      setMineJoinTarget(null)
      cancelPendingPair()
      // Keep incoming offers:「发现我」is the scanned side waiting to confirm.
      setSheetOpen(false)
      setDiscoverSelfOpen(true)
    }
    tryOpen()
    return subscribeLinkedDiscoverSelf(tryOpen)
  }, [mineNode, sheetHost])

  // One overlay stack entry for connect / discover / confirm dialogs so back
  // closes the top surface instead of flipping the home device.
  useLayoutEffect(() => {
    if (!sheetHost || mineNode) return
    const hasSurface = Boolean(
      sheetOpen ||
        discoverSelfOpen ||
        pendingCode ||
        shareNeedPeer ||
        mineJoinTarget,
    )
    if (!hasSurface) return
    return pushOverlayBack(() => {
      if (mineJoinTarget) {
        setMineJoinTarget(null)
        return true
      }
      if (pendingCode) {
        cancelPendingPair()
        return true
      }
      if (shareNeedPeer) {
        dismissSameNetworkModal()
        return true
      }
      if (sheetOpen) {
        setSheetOpen(false)
        return true
      }
      if (discoverSelfOpen) {
        setDiscoverSelfOpen(false)
        return true
      }
      return false
    }, 'linked-home-sheet')
  }, [
    discoverSelfOpen,
    mineJoinTarget,
    mineNode,
    pendingCode,
    shareNeedPeer,
    sheetHost,
    sheetOpen,
  ])

  // Connect / Find-me open: start replica, enable channels, expose.
  // Both closed: stop expose (page open = visible; close = hide).
  useEffect(() => {
    if (!sheetHost || mineNode) return
    const sessionGen = ++discoverSessionGenRef.current
    const sessionActive = isLinkedDiscoverSessionActive({
      connectOpen: sheetOpen,
      discoverSelfOpen,
    })
    if (!sessionActive) {
      void setReplicaExposed(false)
        .then((st) => {
          if (discoverSessionGenRef.current === sessionGen) publishPeerLinkStatus(st)
        })
        .catch(() => {
          /* owner may already be down */
        })
      return
    }
    if (available === false) return
    void (async () => {
      const stillThisSession = () =>
        discoverSessionGenRef.current === sessionGen
      try {
        if (available !== true) {
          let ok = isOpenAppReplicaAvailable()
          if (!ok) ok = await probeWebReplicaSidecar()
          if (!stillThisSession()) return
          publishPeerLinkAvailable(ok)
          if (!ok) return
        }
        await ensureReplicaStarted()
        if (!stillThisSession()) return
        const bleResult = await ensureDiscoverBleTransport({
          setBle: () =>
            setReplicaDiscoverChannels(openSessionDiscoverChannels()),
        })
        if (!stillThisSession()) return
        if (bleResult.ok) {
          publishPeerLinkStatus(bleResult.status)
          if (bleResult.guide) setBleGuide(bleResult.guide)
        } else {
          setBleGuide(bleResult.guide)
          publishPeerLinkStatus(
            await setReplicaDiscoverChannels(lanOnlyDiscoverChannels()),
          )
        }
        if (!stillThisSession()) return
        publishPeerLinkStatus(await setReplicaExposed(true))
      } catch (err) {
        if (stillThisSession()) {
          reportError(err instanceof Error ? err.message : String(err))
        }
      }
    })()
  }, [
    available,
    discoverSelfOpen,
    mineNode,
    reportError,
    sheetHost,
    sheetOpen,
  ])

  const { hasPairedPeers } = useLinkedInfoChrome({
    status,
    catalogPeer,
    focusPeerOrigin,
    focusPeerLabel,
    mineNode,
    available,
    onInfoChrome,
  })

  useEffect(() => {
    if (mineNode) return
    return () => onInfoChrome?.(null)
  }, [mineNode, onInfoChrome])

  const {
    spaceMenuHome,
    spaceMenus,
    spaceMenuSpaceId,
    spaceMenuSpacePath,
    menuStack,
    setMenuStack,
    menuLayout,
    openSpaceMenuLeaf,
  } = useLinkedPeerSpaceMenu({
    mineNode,
    pinnedOrigin,
    active,
    chromeOnly,
    onCreate,
    onDiscover,
    onGoSettings,
    onPeerMenuLayout,
    reportError,
  })

  const cells: CatalogCell[] = useMemo(() => {
    void cacheRev
    const byKey = new Map<string, CatalogCell>()
    const pinned =
      catalogPeer?.origin ||
      (mineNode && pinnedOrigin ? pinnedOrigin : '')
    if (pinned) {
      // Online catalog wins alone — do not merge stale cache rows into a live tip.
      if (catalogPeer && catalog.length > 0) {
        for (const app of catalog) {
          byKey.set(app.packageKey, {
            id: app.packageKey,
            name: app.name,
            icon: app.icon ?? DEFAULT_APP_PLACEHOLDER_ICON,
            app,
          })
        }
      } else {
        for (const cached of listScopeCache('peer', pinned)) {
          byKey.set(cached.packageKey, {
            id: cached.packageKey,
            name: cached.name,
            icon: cached.icon ?? DEFAULT_APP_PLACEHOLDER_ICON,
            app: {
              packageKey: cached.packageKey,
              name: cached.name,
              exportable: true,
              icon: cached.icon,
            },
            fromCacheOnly: true,
            peerId: pinned,
          })
        }
      }
    } else {
      for (const cached of listScopeCache('peer')) {
        byKey.set(`${cached.peerId}|${cached.packageKey}`, {
          id: cached.appId,
          name: cached.name,
          icon: cached.icon ?? DEFAULT_APP_PLACEHOLDER_ICON,
          app: {
            packageKey: cached.packageKey,
            name: cached.name,
            exportable: true,
            icon: cached.icon,
          },
          fromCacheOnly: true,
          peerId: cached.peerId,
        })
      }
    }
    return [...byKey.values()]
  }, [cacheRev, catalog, catalogPeer, mineNode, pinnedOrigin])

  // Sheet host must keep rendering so「发现我 / 连接设备」can open,
  // register overlay-back, and show scan — even while probing / offline.
  if (!sheetHost && available === null && !mineNode) {
    return (
      <div
        className="linked-home-panel"
        data-testid="linked-home-probing"
        style={{ padding: '12px 16px 24px' }}
      >
        <p className="linked-home-empty linked-home-empty--block">
          {t('library.runStore.probing')}
        </p>
      </div>
    )
  }

  if (!sheetHost && available === false && !mineNode) {
    if (isDshDesktopLinkedHostBoot()) {
      return <DshLinkedNeedDesktopPanel />
    }
    return (
      <div
        className="linked-home-panel"
        data-testid="linked-home-unavailable"
      >
        <p className="linked-home-empty linked-home-empty--block">
          {t('library.runStore.unavailable')}
        </p>
        <button
          type="button"
          className="intl-first-setup-skip"
          data-testid="linked-home-leave"
          onClick={() => saveHomeScope('mine')}
        >
          {t('chrome.intlSetup.leaveHome')}
        </button>
      </div>
    )
  }

  const localCode = status?.shortCode || '----'
  /** Nested Modal (waiting / share / mine join) — hide sheet so its scrim
   *  does not show as a second translucent frame under the dialog.
   *  Incoming pair confirm is PairOfferHostBridge (portaled host-wide). */
  const sheetOccluded = Boolean(
    mineJoinTarget || pendingCode || shareNeedPeer,
  )
  // Sheet host is an overlay. The sticky same-network entry belongs on the
  // device page it is about, once. Empty grids keep that entry with the
  // empty line so it does not sit on the device name.
  const showShareEntry = Boolean(
    shareLanNeedPeer &&
      !shareNeedPeer &&
      !chromeOnly &&
      (!mineNode ||
        normalizePeerOrigin(shareLanNeedPeer.origin) === pinnedOrigin),
  )
  const shareEntryInEmpty =
    showShareEntry &&
    (mineNode || hasPairedPeers) &&
    cells.length === 0 &&
    !(mineNode && spaceMenuHome)
  const shareEntryButton = showShareEntry ? (
    <button
      type="button"
      className="linked-home-share-need-entry"
      data-testid="linked-share-need-entry"
      onClick={openSameNetworkModal}
    >
      {t('library.runStore.shareLanTitle')}
    </button>
  ) : null

  return (
    <div
      className="linked-home-panel"
      data-testid={
        mineNode
          ? 'mine-peer-home-grid'
          : chromeOnly
            ? 'linked-home-chrome-host'
            : 'linked-home-panel'
      }
      data-mine-node-origin={mineNode ? pinnedOrigin : undefined}
    >
      {!mineNode && status?.exposed && status.multicastReceiveOk === false ? (
        <p
          className="linked-home-recv-fault"
          data-testid="linked-multicast-recv-fault"
        >
          {t('chrome.home.multicastReceiveFault')}
        </p>
      ) : null}

      {!shareEntryInEmpty ? shareEntryButton : null}

      {!mineNode && !chromeOnly && !hasPairedPeers ? (
        <p
          className="linked-home-empty linked-home-empty--block"
          data-testid="linked-home-empty-hint"
        >
          {t('chrome.home.linkedEmptyUseMenu')}
        </p>
      ) : null}

      {!chromeOnly && (mineNode || hasPairedPeers) ? (
        <div
          className="linked-home-grid-wrap"
          data-testid={
            mineNode
              ? spaceMenuHome
                ? 'mine-peer-menu-grid'
                : 'mine-peer-apps'
              : 'linked-home-grid'
          }
          data-space-menu-home={spaceMenuHome ? 'true' : 'false'}
        >
          {mineNode && spaceMenuHome ? (
            <MinePeerMenuGrid
              menus={spaceMenus}
              menuStack={menuStack}
              layout={menuLayout}
              emptyLabel={t('chrome.home.peerMenusEmpty')}
              spaceId={spaceMenuSpaceId}
              spacePath={spaceMenuSpacePath}
              peerOrigin={pinnedOrigin || null}
              workspaceSlot="sepzok.workspace"
              onOpenFolder={(id) => {
                setMenuStack((s) => {
                  const next = [...s, id]
                  pushPocketView('scene', { homeFolderDepth: next.length })
                  return next
                })
              }}
              onOpenLeaf={(menuId) => {
                void openSpaceMenuLeaf(menuId)
              }}
            />
          ) : cells.length === 0 ? (
            <div className="linked-home-empty-state">
              <p className="linked-home-empty" data-testid="linked-grid-empty">
                {catalogPeer || mineNode
                  ? t('chrome.home.peerAppsEmpty')
                  : t('chrome.home.linkedGridEmpty')}
              </p>
              {shareEntryInEmpty ? shareEntryButton : null}
            </div>
          ) : (
            <LibraryAppsScreenPager
              cells={cells}
              layoutKey={`linked:${catalogPeer?.origin || pinnedOrigin || 'offline'}:${cells.length}:${cacheRev}`}
              surface="home"
              footer={null}
              footerH={0}
              onPageMeta={onPageMeta}
              renderCell={(cell) => {
                return (
                <AppsIconCell
                  key={cell.id}
                  appId={cell.id}
                  name={cell.name}
                  icon={cell.icon}
                  size={APP_SCREEN_ICON_SIZE}
                  selectMode={false}
                  selected={false}
                  glass
                  onSelect={() =>
                    onOpenPeerApp(cell.app, {
                      fromCacheOnly: cell.fromCacheOnly,
                      peerId: cell.peerId || catalogPeer?.origin,
                    })
                  }
                  onEnterSelect={() => {
                    const peerId =
                      cell.peerId ||
                      catalogPeer?.origin ||
                      listScopeCache('peer').find(
                        (c) => c.packageKey === cell.app.packageKey,
                      )?.peerId ||
                      ''
                    setPromoteTarget(cell.app)
                    setPromotePeerId(peerId)
                  }}
                  onToggleSelect={() => {}}
                />
                )
              }}
            />
          )}
        </div>
      ) : null}

      <LinkedConnectSheet
        sheetHost={sheetHost}
        mineNode={mineNode}
        sheetOpen={sheetOpen}
        sheetOccluded={sheetOccluded}
        localCode={localCode}
        connectSheetScrollRef={connectSheetScrollRef}
        connectScanBusy={connectScanBusy}
        scanAbortRef={scanAbortRef}
        onConnectScan={onConnectScan}
        setSheetOpen={setSheetOpen}
        setDiscoverSelfOpen={setDiscoverSelfOpen}
        peers={peers}
        officialListTick={officialListTick}
        setOfficialListTick={setOfficialListTick}
        offlineOrigins={offlineOrigins}
        catalogPeer={catalogPeer}
        busyOrigin={busyOrigin}
        onConnect={onConnect}
        setMineJoinTarget={setMineJoinTarget}
        expandedPeerOrigin={expandedPeerOrigin}
        setExpandedPeerOrigin={setExpandedPeerOrigin}
        setForgetTarget={setForgetTarget}
        refresh={refresh}
        onError={onError}
      />
      {sheetHost && discoverSelfOpen && !mineNode && !sheetOccluded ? (
        <LinkedDiscoverSelfSheet
          shortCode={status?.shortCode || localCode}
          replicaOrigin={status?.origin}
          anonymousId={status?.anonymousId}
          onClose={() => setDiscoverSelfOpen(false)}
          onMessage={reportMessage}
          onError={reportError}
        />
      ) : null}

      {forgetTarget ? (
        <DeviceRemoveConfirm
          name={
            getMineDevice(forgetTarget.anonymousId || forgetTarget.origin)
              ?.name ||
            forgetTarget.shortCode ||
            forgetTarget.label
          }
          onCancel={() => setForgetTarget(null)}
          onConfirm={() => {
            const peer = forgetTarget
            setForgetTarget(null)
            setExpandedPeerOrigin('')
            forgetPeerNow(peer)
          }}
        />
      ) : null}

      <HostToast message={sheetToast} onDismiss={() => setSheetToast('')} />
      <HostToast
        message={sheetToastError}
        tone="error"
        onDismiss={() => setSheetToastError('')}
      />

      {bleGuide?.kind === 'permission' ? (
        <Modal
          className="decision-surface"
          title={t('chrome.home.blePermissionTitle')}
          confirmLabel={
            bleGuide.denied
              ? t('chrome.home.blePermissionSettings')
              : t('prompts.modal.confirm')
          }
          cancelLabel={t('chrome.common.close')}
          onCancel={() => setBleGuide(null)}
          onConfirm={() => {
            if (bleGuide.denied) {
              openHostAppSettings()
            }
            setBleGuide(null)
          }}
        >
          <p data-testid="linked-ble-permission-guide">
            {t('chrome.home.blePermissionBody')}
          </p>
        </Modal>
      ) : null}

      {bleGuide?.kind === 'adapter' ? (
        <Modal
          className="decision-surface"
          title={t('chrome.home.bleAdapterTitle')}
          confirmLabel={t('prompts.modal.confirm')}
          showCancel={false}
          onCancel={() => setBleGuide(null)}
          onConfirm={() => setBleGuide(null)}
        >
          <p data-testid="linked-ble-adapter-guide">
            {t('chrome.home.bleAdapterBody')}
          </p>
        </Modal>
      ) : null}

      {isDialogOwner && shareNeedPeer ? (
        <Modal
          className="decision-surface"
          title={t('library.runStore.shareLanTitle')}
          confirmLabel={t('library.runStore.shareLanRetry')}
          cancelLabel={t('chrome.common.close')}
          onCancel={() => dismissSameNetworkModal()}
          onConfirm={() => onShareLanRetry()}
        >
          <p>{t('library.runStore.shareLanBody')}</p>
          <p className="linked-home-share-peer" data-testid="linked-share-peer">
            {shareNeedPeer.shortCode || shareNeedPeer.label}
          </p>
          {(status?.shareLanSsid || status?.shareLanActive) && (
            <div
              className="linked-home-share-creds"
              data-testid="linked-share-creds"
            >
              <p>
                {t('library.runStore.shareLanSsid')}:{' '}
                <strong>{status?.shareLanSsid || '—'}</strong>
              </p>
              <p>
                {t('library.runStore.shareLanPassword')}:{' '}
                <strong>{status?.shareLanPassword || '—'}</strong>
              </p>
            </div>
          )}
          <div className="linked-home-share-actions">
            <button
              type="button"
              className="btn btn-primary"
              data-testid="linked-share-start"
              disabled={shareBusy}
              onClick={() => onShareLanStartLocal()}
            >
              {shareBusy
                ? t('library.runStore.working')
                : t('library.runStore.shareLanStart')}
            </button>
            {status?.shareLanActive ? (
              <button
                type="button"
                className="btn btn-ghost"
                data-testid="linked-share-stop"
                onClick={async () => {
                  try {
                    await stopShareLan()
                    await refresh()
                  } catch (err) {
                    onError?.(
                      err instanceof Error ? err.message : String(err),
                    )
                  }
                }}
              >
                {t('library.runStore.shareLanStop')}
              </button>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {mineJoinTarget ? (
        <MineJoinConfirmModal
          target={mineJoinTarget}
          busy={mineJoinBusy}
          onCancel={() => setMineJoinTarget(null)}
          onConfirm={(name) => {
            const target = mineJoinTarget
            setMineJoinBusy(true)
            void (async () => {
            try {
              await startMineClaimRequest({
                deviceId: target.deviceId,
                name,
                origin: target.origin,
                anonymousId: target.anonymousId,
              })
              setMineJoinTarget(null)
              setSheetOpen(false)
              setDiscoverSelfOpen(false)
              onMessage?.(t('chrome.home.mineClaimWaiting'))
              refresh()
            } catch (err) {
              const code = err instanceof Error ? err.message : String(err)
              const msg =
                code === 'mine_claim_need_pair'
                  ? t('chrome.home.mineClaimNeedPair')
                  : code === 'mine_claim_need_login'
                    ? t('chrome.home.mineClaimNeedLogin')
                    : code === 'mine_claim_not_owner'
                      ? t('chrome.home.mineClaimNotOwner')
                  : err instanceof Error
                    ? err.message
                    : String(err)
              onError?.(msg)
            } finally {
              setMineJoinBusy(false)
            }
            })()
          }}
        />
      ) : null}

      {isDialogOwner && pendingCode ? (
        <Modal
          className="decision-surface"
          title={t('library.runStore.waitingTitle')}
          confirmLabel={t('library.runStore.dismiss')}
          showCancel={false}
          onConfirm={() => {
            cancelPendingPair()
          }}
          onCancel={() => {
            cancelPendingPair()
          }}
        >
          <p>{pendingCode.label}</p>
          <p className="pair-code">{pendingCode.code}</p>
        </Modal>
      ) : null}

      {openBusy && openTierApp ? (
        <Modal
          className="decision-surface"
          title={openTierApp.name}
          showCancel={false}
          onCancel={() => {}}
          busy
        >
          <div
            className="linked-home-open-progress"
            data-testid="linked-home-open-progress"
          >
            <p className="linked-home-open-progress-status">
              {t('chrome.home.openPeerPulling')}
            </p>
            <div
              className="linked-home-open-progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t('chrome.home.openPeerPulling')}
            >
              <div className="linked-home-open-progress-fill" />
            </div>
          </div>
        </Modal>
      ) : null}

      {overwriteTarget ? (
        <Modal
          className="decision-surface"
          title={overwriteTarget.app.name}
          confirmLabel={t('chrome.home.openPeerOverwriteConfirm')}
          cancelLabel={t('prompts.modal.cancel')}
          onConfirm={() => {
            const { app, peerOrigin } = overwriteTarget
            setOverwriteTarget(null)
            openBusyRef.current = true
            setOpenBusy(true)
            setOpenTierApp(app)
            void (async () => {
              try {
                await afterUiPaint()
                await openPeerData(peerOrigin, app, { skipDirtyCheck: true })
              } catch (err) {
                onError?.(err instanceof Error ? err.message : String(err))
              } finally {
                openBusyRef.current = false
                setOpenBusy(false)
                setOpenTierApp(null)
              }
            })()
          }}
          onCancel={() => setOverwriteTarget(null)}
        >
          <p>{t('chrome.home.openPeerOverwriteWarn')}</p>
        </Modal>
      ) : null}

      {promoteTarget ? (
        <Modal
          className="decision-surface"
          title={promoteTarget.name}
          showCancel
          cancelLabel={t('prompts.modal.cancel')}
          onCancel={() => {
            setPromoteTarget(null)
            setPromotePeerId('')
          }}
        >
          <SettingsActionRow
            title={t('chrome.home.promoteToLocal')}
            preview={t('chrome.home.promoteToLocalHint')}
            testId="linked-promote-local"
            onClick={() => void onPromoteToLocal(promoteTarget)}
          />
          {!mineNode && promotePeerId ? (
            <SettingsActionRow
              title={t('chrome.home.sendProposal')}
              preview={t('chrome.home.sendProposalHint')}
              testId="linked-send-proposal"
              onClick={() => {
                onSendProposal(promoteTarget, promotePeerId)
                setPromoteTarget(null)
                setPromotePeerId('')
              }}
            />
          ) : null}
        </Modal>
      ) : null}
    </div>
  )
}
