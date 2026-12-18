import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { InviteGateView } from '../views/InviteGateView'
import { DisplayCastView, isCastDisplayView } from '../lib/castBridge.ts'
import { OnDeviceSetup } from '../views/OnDeviceSetup'
import { StudioSessionHost } from '../views/studio/pieces/StudioSessionHost.tsx'
import { HostSwipePage } from './HostSwipePage.tsx'
import { ShellPager } from '../components/ShellPager.tsx'
import { useHostLauncherTransition } from '../hooks/useHostLauncherTransition.ts'
import { useStudioSurfaceTransition } from '../hooks/useStudioSurfaceTransition.ts'
import {
  hostLauncherHomePagerFreeze,
  hostLauncherHomePagerHostClass,
  hostLauncherHomePagerMode,
  hostLauncherIsLeavingOverlay,
  hostLauncherOverlayModifiers,
  hostLauncherPaneActive,
  hostLauncherShouldMount,
  hostLauncherShouldRenderPage,
  hostLauncherShouldShow,
  type HostLauncherKind,
} from '../lib/hostLauncherTransition.ts'
import {
  hostDockPagesComplete,
  markHostDockInteractive,
  markHostDockMounted,
} from '../lib/hostDockFirst.ts'
import { afterHostPaint } from '../lib/hostUiLane.ts'
import {
  collectShellPagerPages,
  hostViewPagerKey,
  shouldMountShellPagerNeighbor,
  isSwipeableHostView,
  rememberDockPagerKey,
  seedDockPagerKeys,
  type ShellPagerPage,
} from '../lib/shellPager/shellPager.ts'
import { isDrawDocApp } from '../lib/draw/identity.ts'
import { installDrawDoc, readDrawDocFromApp } from '../lib/draw/install.ts'
import {
  installVoxelWorld,
  readVoxelWorldPackage,
  voxelContentHash,
} from '../lib/voxel/install.ts'
import { isVoxelWorldApp, hasVoxelWorldPayload } from '../lib/voxel/identity.ts'
import { hydrateListedApp } from '../lib/db.ts'
import type { DrawDoc } from 'sepzok-draw/core'
import {
  cloudPhoneLogin,
  cloudSendPhoneCode,
  formatUnknownError,
} from '../lib/cloud'
import { fusionAuthAvailable, loginWithFusion, FUSION_CARRIER_LOGIN_BUILD, fusionPhoneMethod, isFusionPhoneMethod } from '../lib/cloud/fusionLogin.ts'
import { usePhoneLoginMethod } from '../lib/cloud/usePhoneLoginMethod.ts'
import { applyWorkspaceAfterAccount } from '../lib/workspace/switch.ts'
import { promoteE2eLoginToSessionReload } from '../lib/e2eAuth.ts'
import {
  commitSessionNavigationAfterLogin,
  shouldClearLoginBusyForNativeOutcome,
  shouldClearLoginBusyAfterAttempt,
} from '../lib/cloud/nativeLoginBusy.ts'
import { setLegalAccepted } from '../lib/cloud/serviceProfile.ts'
import { setInviteGateState } from '../lib/inviteGate'
import {
  getFirstRunPhase,
  markFirstRunDone,
  markFirstRunRitualDone,
} from '../lib/firstRun/state.ts'
import { waitingForStudioLogin, cancelStudioLogin } from '../lib/firstRun/studioLogin.ts'
import { applyAfterCloudSession } from '../lib/firstRun/afterLogin.ts'
import { applyAfterLoginDestination } from '../lib/firstRun/loginReturn.ts'
import {
  completeFirstRunOwnPath,
  isFirstRunConnectPending,
} from '../lib/firstRun/connect.ts'
import { markCreateGuideDone } from '../lib/createGuide/state'
import {
  isStudioSessionLive,
  readStudioSession,
  reconcileForegroundStudioPark,
} from '../lib/studio/session'
import {
  leaveStudioForeground,
  type StudioLeaveResult,
  type StudioLeaveVia,
} from '../lib/studio/leave'
import { tryRestoreCreateSheetFromRunMode } from '../lib/studio/createMobileMode.ts'
import {
  createPreviewMode as readCreatePreviewMode,
  setCreatePreviewMode,
} from '../lib/studio/createPreviewStack.ts'
import { resolveHostUiKind } from '../lib/hostUiKind.ts'
import { reportShellDebug } from '../lib/diagnostics/shellDebug'
import {
  captureBackTrace,
  rememberLastBack,
  type ZaogetBackWindow,
} from '../lib/backTrace'
import {
  resolveStudioHostParkMode,
  shouldMountStudioSession,
} from '../lib/studio/studioMount'
import { studioSurfaceSessionActive } from '../lib/studio/studioSurfaceTransition.ts'
import { isParkedOverlayReplayAppId } from '../lib/studio/parkedOverlayReplay'
import type { StudioSessionRecord } from './useStudioLauncher'
import type { AppPresentation } from '../lib/appSurface'
import type { StudioIntent } from '../lib/studioPanel'
import type { ApiSettings, AppView, HostShellView, PocketApp } from '../types'
import type { PickedImage } from '../lib/pickImageFiles'
import type { PocketHistoryExtras } from '../lib/navHistory'
import type { useT } from '../lib/i18n/react'
import type { RegistrationSeatNotice } from '../lib/cloud/registrationSeatNotice.ts'
import type { AccountCloudAvailability } from '../lib/cloud/accountCloudAvailability.ts'
import { pluginRouteEnabled } from '../lib/capability/pluginRoutes.assembled.ts'
import { isPlayerBuild } from '../lib/player/mode.ts'
import { setNearbyReceiveIntent } from '../lib/transferBridge.ts'

const DrawView = lazy(() =>
  import('../views/drawEntry').then((m) => ({ default: m.DrawView })),
)
const ProjectView = lazy(() =>
  import('../views/ProjectView').then((m) => ({ default: m.ProjectView })),
)
const StudioSurfaceView = lazy(() =>
  import('../views/studio/StudioSurfaceView.tsx').then((m) => ({
    default: m.StudioSurfaceView,
  })),
)
const VoxelView = lazy(() =>
  import('../views/voxelEntry').then((m) => ({ default: m.VoxelView })),
)

type Translate = ReturnType<typeof useT>

export type AppRouterProps = {
  view: HostShellView
  t: Translate
  inviteBusy: boolean
  inviteError: string | null
  setInviteError: (err: string | null) => void
  setInviteBusy: (busy: boolean) => void
  loginFactorFlags: { requiresInvite: boolean; requiresSms: boolean }
  seatNotice?: RegistrationSeatNotice
  accountCloud: AccountCloudAvailability
  onInviteLegalChange?: (checked: boolean) => void
  navigateView: (
    next: AppView,
    mode?: 'push' | 'replace',
    extras?: PocketHistoryExtras,
  ) => void
  settings: ApiSettings
  goHome: () => void
  apps: PocketApp[]
  recentAppsForBar: { id: string; name: string }[]
  pendingCreateId: string | null
  pendingDraftApp: PocketApp | null
  openRun: (
    id: string,
    opts?: {
      historyMode?: 'push' | 'replace'
      actionId?: string
      actionArguments?: Record<string, unknown>
    },
  ) => void
  leaveStudioToRun: (id: string, openedFromRun?: boolean) => void
  leaveStudioToBack: () => void
  openStudio: (
    app: PocketApp,
    opts?: {
      openChat?: boolean
      seedDraft?: string
      seedImages?: PickedImage[]
      intent?: StudioIntent
      autoSubmit?: boolean
      skipGuidePick?: boolean
    },
  ) => void
  activeId: string | null
  appPresentation: AppPresentation
  runReloadToken: number
  openStandalone: (id: string) => void
  refreshApps: () => Promise<void>
  openConfirmedTrial: (id: string) => void
  clearShellTab: () => void
  setHomeReload: (fn: (n: number) => number) => void
  libraryDetailAppId: string | null
  librarySurface: 'chats' | 'manage'
  libraryPane: import('../lib/navHistory').LibraryPane | null
  libraryPermissionAppId: string | null
  drawLaunchAppId: string | null
  setDrawLaunchAppId: (id: string | null) => void
  voxelLaunchAppId: string | null
  setVoxelLaunchAppId: (id: string | null) => void
  openLibrary: (shelf?: string) => void
  openVoiceChat: () => void
  openLibraryDetail: (appId: string) => void
  closeLibraryDetail: () => void
  openLibraryPane: (pane: import('../lib/navHistory').LibraryPane) => void
  openLibraryPermissionApp: (appId: string) => void
  closeLibraryPermissionApp: () => void
  closeLibraryPane: () => void
  bootMessage: string
  bootError: string
  setBootMessage: (msg: string) => void
  setBootError: (msg: string) => void
  setSettings: (next: ApiSettings) => void
  setSettingsImmersed: (on: boolean) => void
  beginNewAppStudio: (opts?: {
    seedDraft?: string
    autoSubmit?: boolean
    /** 首页想点子：创作台按 seedDraft 直接出想法卡。具体制作不要传。 */
    ideaHandoff?: boolean
    name?: string
    fromHomeChat?: boolean
    productRemixReplayId?: string
    productRemixFixture?: import('../lib/studio/createReplayTypes.ts').CreateReplayFixture
  }) => void
  /** 首页对话里「打开创作」：按应用 id 打开已有创作。 */
  activeApp: PocketApp | null
  studioSessions: Record<string, StudioSessionRecord>
  parkSession: (appId: string) => Promise<boolean>
  parkStudioSessionReconcile: (appId: string) => Promise<boolean>
  confirmParkIfNeeded: (appId: string) => boolean | Promise<boolean>
  applyParkSessionState: (appId: string) => void
  dropSession: (appId: string) => void
  parkIfLiveElseDropSession: (appId: string) => Promise<boolean>
  parkIfLiveElseDropSessionExplicit: (appId: string) => Promise<boolean>
  handleStudioAppChange: (next: PocketApp) => void
  handlePendingCreateCommitStart: (app: PocketApp) => void
  handlePendingCreateCommitted: (app: PocketApp) => void
  setPendingCreateId: (id: string | null) => void
  setActiveApp: (app: PocketApp | null) => void
  setActiveId: (id: string | null) => void
  committingCreateIdRef: { current: string | null }
  /** Player APK waits for the bundled package before mounting RunView. */
  playerReady?: boolean
}

export function AppRouter(props: AppRouterProps) {
  const {
    view,
    t,
    inviteBusy,
    inviteError,
    setInviteError,
    setInviteBusy,
    loginFactorFlags,
    seatNotice = null,
    accountCloud,
    onInviteLegalChange,
    navigateView,
    settings,
    goHome,
    apps,
    pendingCreateId,
    openRun,
    leaveStudioToRun,
    leaveStudioToBack,
    activeId,
    refreshApps,
    drawLaunchAppId,
    setDrawLaunchAppId,
    voxelLaunchAppId,
    setVoxelLaunchAppId,
    setSettings,
    studioSessions,
    parkSession,
    parkStudioSessionReconcile,
    confirmParkIfNeeded,
    applyParkSessionState,
    dropSession,
    parkIfLiveElseDropSessionExplicit,
    clearShellTab,
    handleStudioAppChange,
    handlePendingCreateCommitStart,
    handlePendingCreateCommitted,
    beginNewAppStudio,
    setPendingCreateId,
    setActiveApp,
    setActiveId,
    committingCreateIdRef,
    playerReady = true,
  } = props

  const swipeLive = !isPlayerBuild() && isSwipeableHostView(view)
  const [libraryVisited, setLibraryVisited] = useState(false)
  const [chatVisited, setChatVisited] = useState(false)
  const [discoverVisited, setDiscoverVisited] = useState(false)
  const [settingsVisited, setSettingsVisited] = useState(false)
  const [fusionBridgeReady, setFusionBridgeReady] = useState(() =>
    FUSION_CARRIER_LOGIN_BUILD && fusionAuthAvailable(),
  )
  // phoneLoginSurface is resolved after inviteLegalOk is declared below.

  useEffect(() => {
    let cancelled = false
    const probe = () => {
      if (cancelled) return true
      const ready = FUSION_CARRIER_LOGIN_BUILD && fusionAuthAvailable()
      setFusionBridgeReady(ready)
      return ready
    }
    if (probe()) return () => {
      cancelled = true
    }
    const timers = [100, 300, 800, 2000].map((ms) =>
      window.setTimeout(() => {
        if (probe()) timers.forEach((id) => window.clearTimeout(id))
      }, ms),
    )
    return () => {
      cancelled = true
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [])
  const { phase, exitKind, activeKind, onOverlayAnimationEnd } =
    useHostLauncherTransition(view)
  const [exitSheetPainted, setExitSheetPainted] = useState(false)
  const [enterSheetPainted, setEnterSheetPainted] = useState(false)
  // Two frames after is-exiting: finishGoHome already used the first rAF.
  // Inner callback is the only place this flag turns true.
  useEffect(() => {
    if (phase !== 'exiting') {
      setExitSheetPainted(false)
      return
    }
    let cancelled = false
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        if (!cancelled) setExitSheetPainted(true)
      })
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [phase])
  // Two frames after is-entering: mount discover/settings body under the
  // sheet (paneActive still false). Same-frame mount stalls then snaps.
  useEffect(() => {
    if (phase !== 'entering') {
      setEnterSheetPainted(false)
      return
    }
    let cancelled = false
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        if (!cancelled) setEnterSheetPainted(true)
      })
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [phase])
  const homePagerMode = hostLauncherHomePagerMode({
    swipeLive,
    phase,
    exitSheetPainted,
  })
  const freezeHomePager = hostLauncherHomePagerFreeze(homePagerMode)
  const homePagerHostMod = hostLauncherHomePagerHostClass(homePagerMode)
  // Freeze props until live so goHome's setActiveId + setView cannot reconcile
  // the icon grid on the exit frames. Preparing only lifts paint hiding.
  const parkedPagerPropsRef = useRef(props)
  const parkedPagerAppIdRef = useRef(activeId)
  if (!freezeHomePager) {
    parkedPagerPropsRef.current = props
    parkedPagerAppIdRef.current = activeId
  }
  const launcherPagePropsRef = useRef(
    {} as Partial<Record<HostLauncherKind, AppRouterProps>>,
  )
  const launcherPageAppIdRef = useRef(
    {} as Partial<Record<HostLauncherKind, string | null>>,
  )
  // Mark visited only after enter finishes — setting it on view change made
  // first enter look like keep-alive and sync-mount Discover/Settings before
  // enterSheetPainted. After visited, bodies stay mounted when parked.
  useEffect(() => {
    if (phase !== 'entered') return
    if (view === 'library') setLibraryVisited(true)
    if (view === 'chat') setChatVisited(true)
    if (view === 'discover') setDiscoverVisited(true)
    if (view === 'settings') setSettingsVisited(true)
  }, [phase, view])
  const {
    phase: studioMotionPhase,
    exitAppId: studioExitAppId,
    activeAppId: studioMotionActiveId,
    onSurfaceAnimationEnd: onStudioSurfaceAnimationEnd,
  } = useStudioSurfaceTransition(view, activeId)
  const lastSwipeRef = useRef<{ view: AppView; activeId: string | null }>({
    view: 'scene',
    activeId: null,
  })
  if (swipeLive) {
    lastSwipeRef.current = { view, activeId }
  }
  const [pagerHeld] = useState(() => !isPlayerBuild())
  const [rememberedDockKeys, setRememberedDockKeys] = useState(seedDockPagerKeys)
  const pagerView = swipeLive ? view : lastSwipeRef.current.view
  const pagerAppId = swipeLive ? activeId : lastSwipeRef.current.activeId
  const centerPage: ShellPagerPage = {
    key: hostViewPagerKey(pagerView, pagerAppId),
    view: pagerView,
    appId: pagerAppId,
  }
  useEffect(() => {
    setRememberedDockKeys((prev) => {
      return rememberDockPagerKey(prev, centerPage.key)
    })
  }, [centerPage.key])

  const pagerPages = collectShellPagerPages({
    rememberedDockKeys,
    center: centerPage,
  })
  // Swipeable home must not wait on plugin reconcile (hostChromeReady).
  const dockPagesReady =
    pagerHeld && hostDockPagesComplete(pagerPages.map((page) => page.key))
  useEffect(() => {
    if (!dockPagesReady) return
    markHostDockMounted()
    afterHostPaint(() => {
      markHostDockInteractive()
    }, 'dock_interactive')
  }, [dockPagesReady])

  const [inviteLegalOk, setInviteLegalOk] = useState(false)
  const inviteFirstRun = getFirstRunPhase() !== 'done'

  // Invite gate never starts checked, even if this session checked before.
  useEffect(() => {
    if (view === 'invite') setInviteLegalOk(false)
  }, [view])

  // Anonymous methods probe only after consent (or when consent is not
  // required beyond first run). Before consent keep the cached surface.
  const { surface: phoneLoginSurface, phoneAuthMethod, retryMethods } =
    usePhoneLoginMethod(
      fusionBridgeReady,
      view === 'invite' && (!inviteFirstRun || inviteLegalOk),
    )

  useEffect(() => {
    if (view !== 'onboarding') return
    markFirstRunRitualDone()
    markFirstRunDone()
    markCreateGuideDone()
    goHome()
  }, [view, goHome])

  useEffect(() => {
    if (view === 'draw' && !pluginRouteEnabled('draw')) {
      setDrawLaunchAppId(null)
      goHome()
      return
    }
    if (view === 'voxel' && !pluginRouteEnabled('voxel')) {
      setVoxelLaunchAppId(null)
      goHome()
    }
  }, [view, goHome, setDrawLaunchAppId, setVoxelLaunchAppId])

  const [drawLaunchDoc, setDrawLaunchDoc] = useState<DrawDoc | undefined>()
  const [voxelLaunchWorld, setVoxelLaunchWorld] = useState<Uint8Array | undefined>()
  const [voxelLaunchError, setVoxelLaunchError] = useState<string | undefined>()
  const [voxelLaunchReady, setVoxelLaunchReady] = useState(false)
  const [voxelOverlayApp, setVoxelOverlayApp] = useState<PocketApp | null>(null)
  const reconcileGenerationRef = useRef(0)
  const performStudioLeaveRef = useRef<
    (entry: StudioSessionRecord, via?: StudioLeaveVia) => Promise<StudioLeaveResult>
  >(() => Promise.resolve('cancelled' as const))

  const performStudioLeave = (
    entry: StudioSessionRecord,
    via: StudioLeaveVia = 'button',
  ) =>
    leaveStudioForeground({
      app: entry.app,
      pendingCreateId,
      committingCreateId: committingCreateIdRef.current,
      openedFromRun: entry.openedFromRun,
      isNewlyCreated: entry.intent === 'new',
      via,
      confirmParkIfNeeded,
      applyPark: applyParkSessionState,
      dropSession,
      onDiscardPendingCreate: () => {
        setPendingCreateId(null)
        setActiveApp(null)
        setActiveId(null)
      },
      goHome,
      leaveStudioToBack,
      leaveStudioToRun,
    })

  performStudioLeaveRef.current = performStudioLeave

  useEffect(() => {
    if (view !== 'studio') {
      const w = window as ZaogetBackWindow
      delete w.__sepzokStudioBack
      return
    }
    const foregroundEntry = Object.values(studioSessions).find(
      (entry) => activeId === entry.app.id,
    )
    const w = window as ZaogetBackWindow
    if (!foregroundEntry) {
      delete w.__sepzokStudioBack
      return
    }
    const entryRef = foregroundEntry
    w.__sepzokStudioBack = () => {
      const chatBack = w.__sepzokStudioChatBack
      if (typeof chatBack === 'function' && chatBack()) {
        w.__sepzokLastBackVia = 'studioChatBack'
        return true
      }
      // Create collapsed to run underlay: reopen the sheet before leaving Studio.
      // Overlay usually handles this first; this covers a missed registration.
      const restoreMode = tryRestoreCreateSheetFromRunMode(
        readCreatePreviewMode(),
        resolveHostUiKind(),
      )
      if (restoreMode) {
        setCreatePreviewMode(restoreMode)
        w.__sepzokLastBackVia = 'createPreviewBack'
        return true
      }
      // Leftover studio-chat entries are invisible once the panel is HUD.
      // Peel them here and the user stays on the same preview — leave handles
      // the chat layer via pop / pop-then-replace.
      w.__sepzokLastBackVia = 'studioLeave'
      const start = captureBackTrace()
      reportShellDebug({
        phase: 'studio_leave',
        persist: false,
        appId: entryRef.app.id,
        data: { step: 'start', via: 'system-back', ...start },
      })
      rememberLastBack({ step: 'start', via: 'studioLeave', ...start })
      void performStudioLeaveRef.current(entryRef, 'system-back').then((result) => {
        const done = captureBackTrace()
        reportShellDebug({
          phase: 'studio_leave',
          persist: false,
          appId: entryRef.app.id,
          data: { step: 'done', result, via: 'system-back', ...done },
        })
        rememberLastBack({ step: 'done', result, via: 'studioLeave', ...done })
      })
      return true
    }
    return () => {
      delete w.__sepzokStudioBack
    }
  }, [view, activeId, studioSessions])

  useEffect(() => {
    if (view !== 'draw' || !drawLaunchAppId) {
      setDrawLaunchDoc(undefined)
      return
    }
    const launched = apps.find((app) => app.id === drawLaunchAppId)
    if (!launched || !isDrawDocApp(launched)) {
      setDrawLaunchDoc(undefined)
      return
    }
    try {
      setDrawLaunchDoc(readDrawDocFromApp(launched))
    } catch {
      setDrawLaunchDoc(undefined)
    }
  }, [view, drawLaunchAppId, apps])

  useEffect(() => {
    if (view !== 'voxel') {
      setVoxelLaunchWorld(undefined)
      setVoxelLaunchError(undefined)
      setVoxelLaunchReady(false)
      setVoxelOverlayApp(null)
      return
    }
    if (!voxelLaunchAppId) {
      setVoxelLaunchWorld(undefined)
      setVoxelLaunchError(undefined)
      setVoxelLaunchReady(true)
      setVoxelOverlayApp(null)
      return
    }
    const listed = apps.find((app) => app.id === voxelLaunchAppId)
    if (!listed || !isVoxelWorldApp(listed)) {
      setVoxelLaunchWorld(undefined)
      setVoxelLaunchError(undefined)
      setVoxelLaunchReady(false)
      setVoxelOverlayApp(null)
      return
    }
    let cancelled = false
    setVoxelLaunchReady(false)
    void (async () => {
      const launched = (await hydrateListedApp(listed)) ?? listed
      if (cancelled) return
      setVoxelOverlayApp(launched)
      if (!hasVoxelWorldPayload(launched)) {
        setVoxelLaunchWorld(undefined)
        setVoxelLaunchError(undefined)
        setVoxelLaunchReady(true)
        return
      }
      try {
        const bytes = await readVoxelWorldPackage(launched)
        if (cancelled) return
        setVoxelLaunchWorld((prev) =>
          prev && voxelContentHash(prev) === voxelContentHash(bytes) ? prev : bytes,
        )
        setVoxelLaunchError(undefined)
        setVoxelLaunchReady(true)
      } catch (err) {
        if (cancelled) return
        setVoxelLaunchWorld(undefined)
        setVoxelLaunchError(
          recordAndSoftMessage(err, { tags: ['AppRouter'] }),
        )
        setVoxelLaunchReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [view, voxelLaunchAppId, apps, t])

  useEffect(() => {
    if (view === 'studio') return
    const generation = ++reconcileGenerationRef.current
    void (async () => {
      for (const entry of Object.values(studioSessions)) {
        if (generation !== reconcileGenerationRef.current) return
        const action = reconcileForegroundStudioPark({
          viewIsStudio: false,
          foregroundAppId: entry.app.id,
          hasForegroundEntry: true,
          foregroundParked: entry.parked,
          live: isStudioSessionLive(readStudioSession(entry.app.id)),
        })
        if (action === 'park') {
          await parkStudioSessionReconcile(entry.app.id)
        } else if (action === 'drop') {
          dropSession(entry.app.id)
        }
      }
    })()
  }, [view, activeId, studioSessions, parkStudioSessionReconcile, dropSession])

  return (
    <>
      {view === 'invite' ? (
        <InviteGateView
          busy={inviteBusy}
          error={inviteError}
          requiresInvite={loginFactorFlags.requiresInvite}
          requiresSms={loginFactorFlags.requiresSms}
          seatNotice={seatNotice}
          accountCloud={accountCloud}
          firstRun={inviteFirstRun}
          legalChecked={inviteLegalOk}
          onLegalCheckedChange={(checked) => {
            setInviteLegalOk(checked)
            setLegalAccepted(checked)
            onInviteLegalChange?.(checked)
          }}
          onSkip={() => {
            setInviteError(null)
            completeFirstRunOwnPath()
            goHome()
          }}
          onSendCode={async (phone) => {
            try {
              await cloudSendPhoneCode(phone)
            } catch (err) {
              setInviteError(
                formatUnknownError(err, t('errors.cloud.inviteRedeemFailed')),
              )
            }
          }}
          phoneLoginSurface={phoneLoginSurface}
          onRetryMethods={retryMethods}
          onNativeLogin={
            FUSION_CARRIER_LOGIN_BUILD
              ? async (input) => {
            setInviteBusy(true)
            setInviteError(null)
            let sessionNavigationStarted = false
            let terminalOutcome:
              | 'signed-in'
              | 'fallback'
              | 'error'
              | 'cancelled'
              | undefined
            try {
              const outcome = await loginWithFusion({
                inviteCode: input?.inviteCode,
                phoneAppMethod:
                  FUSION_CARRIER_LOGIN_BUILD && isFusionPhoneMethod(phoneAuthMethod)
                  ? fusionPhoneMethod()
                  : undefined,
              })
              if (outcome.status === 'signed-in') {
                setInviteGateState('redeemed')
                markFirstRunDone()
                markCreateGuideDone()
                await applyWorkspaceAfterAccount(outcome.user, {
                  skipReload: true,
                })
                setSettings(await applyAfterCloudSession())
                if (inviteFirstRun) {
                  applyAfterLoginDestination({ view: 'scene' })
                }
                sessionNavigationStarted = commitSessionNavigationAfterLogin({
                  promoteE2e: promoteE2eLoginToSessionReload,
                })
                terminalOutcome = 'signed-in'
                return 'signed-in'
              }
              if (outcome.status === 'cancelled') {
                setInviteError(t('errors.cloud.fusionCancelled'))
                terminalOutcome = 'cancelled'
                return 'cancelled'
              }
              if (outcome.status === 'error') {
                setInviteError(outcome.message)
                terminalOutcome = 'error'
                return 'error'
              }
              if (FUSION_CARRIER_LOGIN_BUILD && isFusionPhoneMethod(phoneAuthMethod)) {
                setInviteError(t('errors.cloud.phoneLoginOff'))
                terminalOutcome = 'error'
                return 'error'
              }
              terminalOutcome = 'fallback'
              return 'fallback'
            } catch (err) {
              setInviteError(
                formatUnknownError(err, t('errors.cloud.inviteRedeemFailed')),
              )
              terminalOutcome = 'error'
              return 'error'
            } finally {
              if (
                shouldClearLoginBusyForNativeOutcome(
                  terminalOutcome,
                  sessionNavigationStarted,
                )
              ) {
                setInviteBusy(false)
              }
            }
              }
            : undefined
          }
          onSubmit={async (input) => {
            setInviteBusy(true)
            setInviteError(null)
            let sessionNavigationStarted = false
            try {
              const { user } = await cloudPhoneLogin(input)
              setInviteGateState('redeemed')
              markFirstRunDone()
              markCreateGuideDone()
              await applyWorkspaceAfterAccount(user, { skipReload: true })
              setSettings(await applyAfterCloudSession())
              if (inviteFirstRun) {
                applyAfterLoginDestination({ view: 'scene' })
              }
              sessionNavigationStarted = commitSessionNavigationAfterLogin({
                promoteE2e: promoteE2eLoginToSessionReload,
              })
            } catch (err) {
              setInviteError(
                formatUnknownError(err, t('errors.cloud.inviteRedeemFailed')),
              )
            } finally {
              if (shouldClearLoginBusyAfterAttempt(sessionNavigationStarted)) {
                setInviteBusy(false)
              }
            }
          }}
        />
      ) : null}

      {view === 'ondevice-setup' ? (
        <OnDeviceSetup
          firstRunPending={isFirstRunConnectPending()}
          onContinue={() => {
            if (isFirstRunConnectPending()) completeFirstRunOwnPath()
            goHome()
          }}
          onDecline={() => {
            completeFirstRunOwnPath()
            goHome()
          }}
        />
      ) : null}

      {isCastDisplayView(view) ? (
        <DisplayCastView
          apps={apps}
          onBack={() => navigateView('library', 'replace')}
          onGoSettings={() =>
            navigateView('settings', 'replace', { settingsPage: 'online' })
          }
        />
      ) : null}

      {pagerHeld ? (
        <div
          className={
            homePagerHostMod
              ? `shell-pager-host ${homePagerHostMod}`
              : 'shell-pager-host'
          }
          aria-hidden={freezeHomePager || !swipeLive}
          inert={freezeHomePager || !swipeLive ? true : undefined}
        >
          {/* Keep ShellPager mounted under library/studio — remounting home on
              every chats↔home hop was the n≈300 return jank. */}
          <ShellPager>
            <div className="shell-pager-track">
              {pagerPages
                .filter((page) => {
                  if (page.role === 'center' || page.role === 'parked') return true
                  if (page.role !== 'before' && page.role !== 'after') return false
                  // The router does not track a gesture peek, so neighbor panes stay unmounted.
                  return shouldMountShellPagerNeighbor(null, page.role)
                })
                .map((page) => (
                <div
                  key={page.key}
                  className="shell-pager-pane"
                  data-side={page.role === 'center' ? undefined : page.role}
                  aria-hidden={
                    freezeHomePager || !swipeLive || page.role !== 'center'
                  }
                  inert={
                    freezeHomePager || !swipeLive || page.role !== 'center'
                      ? true
                      : undefined
                  }
                >
                  <HostSwipePage
                    props={
                      freezeHomePager ? parkedPagerPropsRef.current : props
                    }
                    view={page.view}
                    appId={
                      freezeHomePager
                        ? parkedPagerAppIdRef.current
                        : page.appId
                    }
                    // Enter: keep center active under the overlay (no deactivate
                    // hitch). Exit and preparing stay inactive so the n≈300
                    // cell reconcile waits until the sheet has left.
                    active={page.role === 'center' && !freezeHomePager}
                  />
                </div>
              ))}
            </div>
          </ShellPager>
        </div>
      ) : playerReady ? (
        <HostSwipePage
          props={props}
          view={view}
          appId={activeId}
          active
        />
      ) : null}

      {(() => {
        if (!pagerHeld) return null
        const launchers: Array<{
          kind: HostLauncherKind
          visited: boolean
          frame?: boolean
        }> = [
          { kind: 'library', visited: libraryVisited, frame: true },
          { kind: 'chat', visited: chatVisited },
          { kind: 'discover', visited: discoverVisited },
          { kind: 'settings', visited: settingsVisited },
        ]
        return launchers.map(({ kind, visited, frame }) => {
          const mount = hostLauncherShouldMount({
            kind,
            view,
            visited,
            phase,
            exitKind,
          })
          if (!mount) return null
          const show = hostLauncherShouldShow({ kind, view, phase, exitKind })
          const active = hostLauncherPaneActive({
            kind,
            view,
            phase,
            exitKind,
          })
          const renderPage = hostLauncherShouldRenderPage({
            kind,
            visited,
            phase,
            exitKind,
            show,
            enterSheetPainted,
          })
          const leaving = hostLauncherIsLeavingOverlay({
            phase,
            kind,
            exitKind,
          })
          if (!leaving) {
            launcherPagePropsRef.current[kind] = props
            launcherPageAppIdRef.current[kind] = activeId
          }
          return (
            <div
              key={kind}
              className={[
                'host-launcher-app',
                hostLauncherOverlayModifiers({
                  phase,
                  kind,
                  activeKind,
                  exitKind,
                  show,
                }),
              ]
                .filter(Boolean)
                .join(' ')}
              data-apps-screen-frame={frame ? '' : undefined}
              aria-hidden={!show}
              inert={!show ? true : undefined}
              onAnimationEnd={(event) => onOverlayAnimationEnd(kind, event)}
            >
              {/* Body: first enter after enterSheetPainted; visited keep-alive
                  stays mounted when parked; exit keeps the leaving body. */}
              {renderPage ? (
                <HostSwipePage
                  props={
                    leaving
                      ? launcherPagePropsRef.current[kind] ?? props
                      : props
                  }
                  view={kind}
                  appId={
                    leaving
                      ? (launcherPageAppIdRef.current[kind] ?? activeId)
                      : activeId
                  }
                  active={active}
                />
              ) : null}
            </div>
          )
        })
      })()}

      <Suspense fallback={null}>
        {view === 'project' ? (
          <ProjectView onBack={() => goHome()} />
        ) : null}

        {view === 'draw' && pluginRouteEnabled('draw') ? (
          <DrawView
            settings={settings}
            onBack={() => {
              setDrawLaunchAppId(null)
              goHome()
            }}
            initialDoc={drawLaunchDoc}
            onDeliver={async (_png, doc) => {
              const result = await installDrawDoc(doc)
              await refreshApps()
              return { name: result.app.name, updated: result.updated }
            }}
          />
        ) : null}

        {view === 'voxel' && pluginRouteEnabled('voxel') ? (
          <VoxelView
            settings={settings}
            onBack={() => {
              setVoxelLaunchAppId(null)
              goHome()
            }}
            appId={voxelLaunchAppId}
            overlayApp={voxelOverlayApp}
            initialWorld={voxelLaunchWorld}
            openError={voxelLaunchError}
            opening={Boolean(view === 'voxel') && !voxelLaunchReady && !voxelLaunchError}
            onDeliver={async (bytes) => {
              const result = await installVoxelWorld(bytes)
              await refreshApps()
              return { name: result.app.name, updated: result.updated }
            }}
          />
        ) : null}
      </Suspense>

      {Object.values(studioSessions).map((entry) => {
        const isForeground =
          // Ignore parked while view is still studio — leave used to mark
          // parked before History peeled, which hid create chrome before the
          // chats list could unhide (blank gap at catalog scale).
          view === 'studio' && activeId === entry.app.id
        if (isParkedOverlayReplayAppId(entry.app.id)) return null
        if (
          !shouldMountStudioSession({
            parked: entry.parked,
            isForeground,
          })
        ) {
          return null
        }
        const parkMode = resolveStudioHostParkMode({
          isForeground,
          snapshot: readStudioSession(entry.app.id),
        })
        return (
          <StudioSessionHost
            key={`${entry.app.id}:${entry.launchId}`}
            parkMode={parkMode}
            isForeground={isForeground}
            appId={entry.app.id}
            motionPhase={studioMotionPhase}
            exitAppId={studioExitAppId}
            activeAppId={studioMotionActiveId}
            onMotionAnimationEnd={onStudioSurfaceAnimationEnd}
            bootLabel={entry.app.name}
          >
            <Suspense fallback={null}>
            <StudioSurfaceView
              app={entry.app}
              sessionActive={studioSurfaceSessionActive({
                isForeground,
                phase: studioMotionPhase,
              })}
              settings={settings}
              onAppChange={handleStudioAppChange}
              onAppsRefresh={refreshApps}
              pendingCreate={
                pendingCreateId === entry.app.id ||
                entry.app.createPending === true
              }
              openedFromRun={entry.openedFromRun}
              onPendingCreateCommitStart={handlePendingCreateCommitStart}
              onPendingCreateCommitted={handlePendingCreateCommitted}
              initialDraft={entry.autoSubmit ? '' : entry.seedDraft}
              autoSubmit={entry.autoSubmit}
              initialIdeaHandoff={entry.ideaHandoff === true}
              onForkCreate={({ seedDraft }) =>
                beginNewAppStudio({ seedDraft, autoSubmit: true })
              }
              initialImages={entry.seedImages}
              initialOpenChat={entry.openChat}
              initialIntent={entry.intent}
              onBack={() => performStudioLeave(entry)}
              onUseApp={(appId) => {
                dropSession(appId)
                // Foreground Studio sits in History; push a run on top and back
                // lands on the dropped session. A parked session is not in History.
                if (isForeground) leaveStudioToRun(appId, entry.openedFromRun)
                else openRun(appId)
              }}
              onGoSettings={(page) => {
                void (async () => {
                  const login = page === 'online-account' && waitingForStudioLogin(entry.app.id)
                  const ok = await (login ? parkSession : parkIfLiveElseDropSessionExplicit)(entry.app.id)
                  if (!ok) {
                    if (login) cancelStudioLogin()
                    return
                  }
                  navigateView('settings', 'push', { settingsPage: page || 'ai' })
                })()
              }}
              onOpenNearbyReceive={(joinText) => {
                void (async () => {
                  const ok = await parkIfLiveElseDropSessionExplicit(entry.app.id)
                  if (!ok) return
                  setNearbyReceiveIntent(joinText)
                  clearShellTab()
                  navigateView('discover', 'push', { discoverPane: 'nearby' })
                })()
              }}
              onOpenDraw={
                pluginRouteEnabled('draw')
                  ? () => {
                      void (async () => {
                        const ok = await parkIfLiveElseDropSessionExplicit(
                          entry.app.id,
                        )
                        if (!ok) return
                        setDrawLaunchAppId(null)
                        navigateView('draw', 'push')
                      })()
                    }
                  : undefined
              }
            />
            </Suspense>
          </StudioSessionHost>
        )
      })}
    </>
  )
}
