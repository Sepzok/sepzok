import { useInstallPeerActionHost } from './lib/meshBridge.ts'
import { isCastDisplayView } from './lib/castBridge.ts'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { CallAlertHost } from './components/CallAlertHost'
import { FirstRunInvite } from './components/FirstRunInvite'
import { HostCapabilitySheet } from './components/HostCapabilitySheet'
import { CapabilityPackEnableHost } from './components/CapabilityPackEnablePrompt'
import { HostDataRepairGate } from './components/HostDataRepairGate'
import { StudioLiveLimitHost } from './components/StudioLiveLimitHost'
import {
  listStudioOverlayAppIds,
  readStudioOverlayRevision,
  subscribeStudioSession,
} from './lib/studio/session'
import { installStudioExitBeforeUnloadGuard } from './lib/studio/exitGuard.ts'
import { GatewayConfirmHost } from './components/GatewayConfirmHost'
import {
  MineDevicePickModal,
  MineSensorConsentModal,
  MineSlotSwitchBar,
  SessionDataConsentModal,
} from './lib/hostNodeSurfaces.ts'
import { StudioHttpGatewayModal } from './components/StudioHttpGatewayModal'
import { LegalConsentPrompt } from './components/LegalConsentPrompt'
import { ChannelGuideHost } from './components/ChannelGuideHost'
import { IntlFirstSetup } from './components/IntlFirstSetup'
import { ScreenshotFeedbackHost } from './components/ScreenshotFeedbackHost'
import { AppReportHost } from './components/AppReportHost'
import { HostOverlays } from './components/HostOverlays.tsx'
import { AppUpdatePromptHost } from './components/AppUpdatePromptHost'
import { TrialConfirmHost } from './components/TrialConfirmHost'
import { HostDialogHost } from './components/HostDialogHost'
import { onlineConnectionSettingsVisible } from './lib/cloud/shippingServiceUi.ts'
import { shellTabId } from './lib/shellNav'
import { useShellTabs } from './lib/useShellTabs.ts'
import {
  readHomeSnapshot,
  subscribeHomeSnapshot,
  writeHomeSnapshot,
} from './lib/homeSnapshot.ts'
import { subscribeWorkspaceLiveApplied } from './lib/workspace/liveApplied.ts'
import {
  isHostColdStartCoverSurface,
  notifyNativeHostLastFrameEligible,
} from './lib/hostColdStart.ts'
import { clearHostCatalogDirty } from './lib/hostCatalogDirty.ts'
import { ChatHoldOverlay } from './components/ChatHoldOverlay'
import { RootHostChatComposer } from './components/RootHostChatComposer.tsx'
import { HostChatContextSheet } from './components/HostChatContextSheet.tsx'
import {
  publishHostChatSheet,
  readHostChatSheet,
  subscribeHostChatSheet,
} from './lib/mobile/hostChatSheet.ts'
import {
  publishRootHostChatSurface,
  type RootHostChatSurface,
} from './lib/mobile/rootHostChatSurface.ts'
import { LauncherDock } from './components/LauncherDock'
import {
  enterHomeManage,
  readHomeManage,
  subscribeHomeManage,
} from './lib/library/homeManage.ts'
import { SessionViewsModeSwitch } from './components/SessionViewsModeSwitch'
import {
  getConversationOpenTick,
  getSessionViewsMobileSnapshot,
  getSurfaceOpenTick,
  hostViewForSeat,
  seatForHostView,
  sessionViewsModeFromSeat,
  setSessionViewsMobileSeat,
  shouldShowSessionViewsModeSwitch,
  requestOpenSurfaceSeat,
  subscribeConversationOpen,
  subscribeSessionViewsMobile,
  subscribeSurfaceOpen,
  type SessionViewsMobileSeat,
} from './lib/sessionViews/mobileSeats.ts'
import { isHostUiDesktop, isHostUiMobile } from './lib/hostUiKind.ts'
import { publishMobileInfoChrome } from './lib/mobile/mobileInfoChrome.ts'
import { bindChatHoldHost } from './lib/mobile/chatHoldHost.ts'
import {
  ensureSvChatScopeFromPeerSurface,
  publishSvChatScope,
  readSvChatScope,
  subscribeSvChatScope,
} from './lib/mobile/svChatScope.ts'
import { requestStudioComposerVoiceArm } from './lib/mobile/studioVoiceArm.ts'
import {
  endDockHoldSession,
  startDockHoldSession,
} from './lib/launcher/dockHoldSession.ts'
import { pushOverlayBack } from './lib/overlayBack.ts'
import { getPeerSpaceSurface, subscribePeerSpaceSurface } from './lib/mineBridge.ts'
import { HostToast } from './components/HostToast'
import { PortHostNoticeHost } from './components/PortHostNoticeHost'
import { LightAppInvokeNoticeHost } from './components/LightAppInvokeNoticeHost'
import { Notice } from './components/Notice'
import { ShareReceiverPicker } from './components/ShareReceiverPicker'
import { getApp, listApps } from './lib/db'
import { isTrialApp } from './lib/officialTemplates/trial.ts'
import { isHomeApp } from './lib/homes'
import { appsListSame } from './lib/library/appsListChange.ts'
import { displayAppName } from './lib/appDisplayName.ts'
import {
  getPrimaryAppSlot,
  shouldShowBottomNav,
} from './lib/shellNav'
import {
  listRecentAppIds,
  pushRecentAppId,
  subscribeRecentAppIds,
} from './lib/recentApps'
import {
  filterVisibleLauncherApps,
  isArchived,
  preferLauncherRevealInCatalog,
} from './lib/libraryOrg'
import { useAppUpdateAutoCheck } from './lib/appUpdate/index.ts'
import { scheduleInstallPing } from './lib/cloud/installPing.ts'
import { isPlayerBuild } from './lib/player/mode.ts'
import { resolveInitialPlayerApp } from './lib/player/boot.ts'
import { clearPendingShare } from './lib/shareTarget'
import { loadSettings, markOnboardingDone, setLastAppId } from './lib/settings'
import { resolvePostWelcomeView } from './lib/ondevice/setupState.ts'
import { isE2eLoginSurface } from './lib/e2eQuery.ts'
import { cloudGetPublicAuthConfig, isCloudBuild } from './lib/cloud'
import { useAccountCloudAvailability } from './lib/cloud/accountCloudAvailability.ts'
import { getServiceProfile, hasLegalAccepted } from './lib/cloud/serviceProfile.ts'
import { pluginRouteEnabled } from './lib/capability/pluginRoutes.assembled.ts'
import {
  registrationSeatNotice,
  type RegistrationSeatNotice,
} from './lib/cloud/registrationSeatNotice.ts'
import { setInviteGateState } from './lib/inviteGate'
import { markCreateGuideDone } from './lib/createGuide/state'
import {
  dismissOnDevicePrompt,
  markFirstRunDone,
} from './lib/firstRun/state.ts'
import { FIRST_RUN_SEED_KEYS } from './lib/firstRun/invitation.ts'
import { settleSpeechIoFirstRun } from './lib/speech/ioPrefs.ts'
import { useHostSpeechInput } from './lib/speech/speechBridge.generated.ts'
import type { ApiSettings, PocketApp } from './types'
import {
  armHostLoadWatch,
  measureHostLoadAsync,
  noteHostLoad,
} from './lib/diagnostics/hostLoadTrace.ts'
import {
  pickedImageFromDataUrl,
  type PickedImage,
} from './lib/pickImageFiles'
import { ShellDebugHud } from './components/ShellDebugHud'
import { BuildBadge } from './components/BuildBadge'
import { useHostChromeReady } from './hooks/useHostChromeReady.ts'
import { DockHoldSessionBind } from './lib/launcher/DockHoldSessionBind.tsx'
import { AppShellFrame } from './components/AppShellFrame'
import { DesktopCompositor } from './desktop/DesktopCompositor.tsx'
import {
  isDesktopGridEnabled,
  type DesktopSlotView,
} from './desktop/desktopSlots.ts'
import { RunView } from './views/RunView'
import { markHostCatalogDirty } from './lib/hostCatalogDirty.ts'
import { hostGroupedSheet, hostStatusBarFillMode } from './lib/hostStatusBarFill.ts'
import {
  armHostFirstPaintHold,
  isHostUiHot,
  runWhenHostIdle,
} from './lib/hostUiLane.ts'
import {
  markHostDockChromeReady,
  markHostDockInteractiveFromChrome,
} from './lib/hostDockFirst.ts'
import { isSwipeableHostView } from './lib/shellPager/shellPager.ts'
import { AppRouter } from './app/AppRouter'
import { resolveBootNavigation, useAppNavigation } from './app/useAppNavigation'
import { useFirstRunInvitation } from './app/useFirstRunInvitation.ts'
import { useShareRouting } from './app/useShareRouting'
import { useStudioLauncher } from './app/useStudioLauncher'
import { useAppHostBootIdle } from './app/useAppHostBootIdle.ts'
import { useAppOpenRun } from './app/useAppOpenRun.ts'
import { useT } from './lib/i18n/react'
import { getLocale } from './lib/i18n/runtime.ts'

export default function App() {
  armHostFirstPaintHold()
  const t = useT()
  const locale = getLocale()
  const [inviteBusy, setInviteBusy] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [seatNotice, setSeatNotice] = useState<RegistrationSeatNotice>(null)
  const [loginFactorFlags, setLoginFactorFlags] = useState<{
    requiresInvite: boolean
    requiresSms: boolean
  }>(() =>
    isE2eLoginSurface()
      ? { requiresInvite: true, requiresSms: true }
      : { requiresInvite: true, requiresSms: false },
  )
  const [inviteLegalEpoch, setInviteLegalEpoch] = useState(0)
  const [settings, setSettings] = useState<ApiSettings>(() => loadSettings())
  const [apps, setApps] = useState<PocketApp[]>(() => readHomeSnapshot())
  const playerBuild = isPlayerBuild()
  const initialPlayerApp = playerBuild ? resolveInitialPlayerApp() : null
  const [activeId, setActiveId] = useState<string | null>(() => {
    const { view, session } = resolveBootNavigation()
    if (view === 'run' || view === 'studio') return session?.appId ?? null
    return null
  })
  const activeIdRef = useRef<string | null>(null)
  activeIdRef.current = activeId
  const [activeApp, setActiveApp] = useState<PocketApp | null>(
    () => initialPlayerApp,
  )
  const activeAppRef = useRef(activeApp)
  activeAppRef.current = activeApp
  const studioStoreMissRef = useRef<{
    pendingCreateId: string | null
    memoryAppFor: (id: string) => PocketApp | null
  }>({
    pendingCreateId: null,
    memoryAppFor: () => null,
  })
  const [, setHomeReload] = useState(0)
  const [runReloadToken, setRunReloadToken] = useState(0)
  /** Per-app reload bumps for desktop multi-phone RunPool. */
  const [runReloadByApp, setRunReloadByApp] = useState<Record<string, number>>(
    {},
  )
  const [shellTabAppId, setShellTabAppId] = useState<string | null>(null)
  const [shellTabRef, setShellTabRef] = useState<string | null>(null)
  const [shellNavError, setShellNavError] = useState('')
  const [shellNavToast, setShellNavToast] = useState('')
  const [settingsImmersed, setSettingsImmersed] = useState(false)
  const [recentAppIds, setRecentAppIds] = useState<string[]>(() =>
    listRecentAppIds(),
  )
  const skipNextTrialConfirmRef = useRef(false)
  const [drawLaunchAppId, setDrawLaunchAppId] = useState<string | null>(() => {
    const { view, session } = resolveBootNavigation()
    return view === 'draw' && pluginRouteEnabled('draw') ? session?.appId ?? null : null
  })
  const [voxelLaunchAppId, setVoxelLaunchAppId] = useState<string | null>(() => {
    const { view, session } = resolveBootNavigation()
    return view === 'voxel' && pluginRouteEnabled('voxel') ? session?.appId ?? null : null
  })
  const [playerReady, setPlayerReady] = useState(
    () => !playerBuild || initialPlayerApp != null,
  )

  const clearShellTab = () => {
    setShellTabAppId(null)
    setShellTabRef(null)
  }

  const refreshApps = useCallback((opts?: { urgent?: boolean }) => {
    const load = async () => {
      const list = await measureHostLoadAsync('list_apps', () => listApps())
      // Catalog icons render from static SVG — no PNG hydrate / setApps churn.
      // Prefer in-memory launcher reveal over a still-pending disk row so a
      // concurrent goHome refresh cannot hide a just-created app.
      setApps((prev) => {
        const merged = preferLauncherRevealInCatalog(prev, list)
        if (appsListSame(prev, merged)) return prev
        writeHomeSnapshot(merged)
        return merged
      })
      clearHostCatalogDirty()
    }
    // Boot level-2 must not wait on the idle lane (RIC can be seconds at n≈100).
    if (opts?.urgent || !isHostUiHot()) return load()
    return new Promise<void>((resolve, reject) => {
      runWhenHostIdle(() => {
        void load().then(resolve, reject)
      }, 'refresh_apps')
    })
  }, [])

  const {
    view,
    setView,
    viewRef,
    runStackDepthRef,
    appPresentation,
    setAppPresentation,
    libraryDetailAppId,
    libraryDetailAppIdRef,
    librarySurface,
    librarySurfaceRef,
    libraryPane,
    libraryPaneRef,
    libraryPermissionAppId,
    applyingHistoryRef,
    navigateView,
    openDiscover,
    openLibrary,
    openChatsList,
    openVoiceChat,
    closeVoiceChat,
    openLibraryDetail,
    closeLibraryDetail,
    openLibraryPane,
    openLibraryPermissionApp,
    closeLibraryPermissionApp,
    closeLibraryPane,
    goHome,
    popStudioChatThen,
  } = useAppNavigation({
    setActiveId,
    setActiveApp,
    clearShellTab,
    refreshApps,
    setHomeReload,
    setShellNavError,
    activeId,
    activeApp,
    studioStoreMissRef,
  })

  const inviteAccountCloud = useAccountCloudAvailability(
    view === 'invite' &&
      isCloudBuild() &&
      getServiceProfile() === 'official' &&
      !isE2eLoginSurface() &&
      hasLegalAccepted(),
  )

  const {
    studioSessions,
    parkSession,
    parkStudioSessionReconcile,
    confirmParkIfNeeded,
    applyParkSessionState,
    dropSession,
    parkIfLiveElseDropSession,
    parkIfLiveElseDropSessionExplicit,
    pendingDraftApp,
    pendingCreateId,
    committingCreateIdRef,
    handleStudioAppChange,
    handlePendingCreateCommitStart,
    handlePendingCreateCommitted,
    openStudio,
    studioOpenedFromRunRef,
    studioLeaveRevealRef,
    beginNewAppStudio,
    openHomeHandoffApp,
    setPendingCreateId,
  } = useStudioLauncher({
    navigateView,
    view,
    viewRef,
    activeIdRef,
    clearShellTab,
    setActiveId,
    setActiveApp,
    setAppPresentation,
    setApps,
    setShellNavError,
    t,
    readLeaveReveal: () => {
      const from = viewRef.current
      if (from === 'library') {
        return {
          view: 'library' as const,
          librarySurface: librarySurfaceRef.current,
          libraryDetailAppId: libraryDetailAppIdRef.current,
          libraryPane: libraryPaneRef.current,
        }
      }
      if (from === 'scene') {
        return { view: 'scene' as const }
      }
      return null
    },
  })
  studioStoreMissRef.current = {
    pendingCreateId,
    memoryAppFor: (id) => {
      if (activeApp?.id === id) return activeApp
      const session = studioSessions[id]?.app
      if (session) return session
      if (pendingCreateId === id && pendingDraftApp) return pendingDraftApp
      return null
    },
  }

  const hostChromeReady = useHostChromeReady()
  // Dock unlock must not wait on plugin reconcile — cold swipe is the hard gate.
  useEffect(() => {
    noteHostLoad('chrome_ready')
    markHostDockChromeReady()
    if (playerBuild) markHostDockInteractiveFromChrome()
    armHostLoadWatch()
  }, [playerBuild])
  useInstallPeerActionHost()
  useEffect(() => {
    ;(location.search.includes('code=') || location.search.includes('error=') || location.hash.includes('access_token=')) && void import('./lib/cloud/oauthReturn.ts').then((m) => m.armWebOAuthReturn(setShellNavToast, t('errors.cloud.loginFailed')))
  }, [])
  const { cloudSpeechReady } = useHostSpeechInput()
  const firstRunInvitation = useFirstRunInvitation({
    hostChromeReady,
    cloudSpeechReady,
    view,
  })
  const studioOverlayRev = useSyncExternalStore(
    subscribeStudioSession,
    readStudioOverlayRevision,
    readStudioOverlayRevision,
  )
  useEffect(() => installStudioExitBeforeUnloadGuard(), [])
  const parkedAppIds = useMemo(
    () =>
      listStudioOverlayAppIds({
        viewIsStudio: view === 'studio',
        activeAppId: activeId,
        sessions: Object.values(studioSessions).map((row) => ({
          appId: row.app.id,
          parked: row.parked,
        })),
      }),
    [activeId, studioOverlayRev, studioSessions, view],
  )

  // The ask sheet belongs to the home surface: any jump elsewhere folds it,
  // so the destination is not shown under a sheet that no longer applies.
  useEffect(() => {
    if (view === 'home' || view === 'scene') return
    if (readHostChatSheet()) publishHostChatSheet(false)
  }, [view])

  // 管理应用 is a mode of the home surface, not another page, so the view effect
  // above never fires. Entering it is still "leaving the ask sheet behind".
  const homeManageOn = useSyncExternalStore(
    subscribeHomeManage,
    readHomeManage,
    () => false,
  )
  useEffect(() => {
    if (!homeManageOn) return
    if (readHostChatSheet()) publishHostChatSheet(false)
  }, [homeManageOn])

  // Hide invite gate when server reports inviteRedeem=false (邀请测试期开关).
  // The anonymous probe waits for legal consent; the epoch bump on the
  // invite checkbox reruns this after acceptance.
  useEffect(() => {
    if (view !== 'invite') return
    if (isE2eLoginSurface()) {
      setLoginFactorFlags({ requiresInvite: true, requiresSms: true })
      return
    }
    if (!hasLegalAccepted()) return
    let cancelled = false
    void cloudGetPublicAuthConfig()
      .then((cfg) => {
        if (cancelled) return
        if (cfg.requiresInvite === false && cfg.requiresSms === false && cfg.inviteRedeem === false) {
          setInviteGateState('skipped')
          markFirstRunDone()
          markCreateGuideDone()
          setView(resolvePostWelcomeView())
          return
        }
        setLoginFactorFlags({
          requiresInvite: cfg.requiresInvite === true || cfg.inviteRedeem === true,
          requiresSms: cfg.requiresSms === true,
        })
        setSeatNotice(
          registrationSeatNotice({
            registrationOpen: cfg.registrationOpen,
            maxUsers: cfg.maxUsers,
            accountCloudAvailable: cfg.accountCloudAvailable,
          }),
        )
      })
      .catch(() => {
        /* keep gate; redeem will surface errors */
      })
    return () => {
      cancelled = true
    }
  }, [view, setView, inviteLegalEpoch, inviteAccountCloud.checkedAt])

  // Android cold-start cover: only refresh while the host shows home/scene.
  useEffect(() => {
    notifyNativeHostLastFrameEligible(isHostColdStartCoverSurface(view))
  }, [view])
  const { settingsBadge } = useAppUpdateAutoCheck({
    clearBadge: view === 'settings',
  })

  useEffect(() => {
    scheduleInstallPing()
  }, [])

  useEffect(() => subscribeRecentAppIds(setRecentAppIds), [])

  useEffect(() => {
    const syncFromWorkspaceLive = () => {
      setApps(readHomeSnapshot())
      setRecentAppIds(listRecentAppIds())
      setActiveId(null)
      setActiveApp(null)
      void refreshApps({ urgent: true })
    }
    const unsubSnap = subscribeHomeSnapshot(() => {
      setApps(readHomeSnapshot())
    })
    const unsubLive = subscribeWorkspaceLiveApplied(syncFromWorkspaceLive)
    return () => {
      unsubSnap()
      unsubLive()
    }
  }, [refreshApps])

  const shellTabs = useShellTabs()

  useEffect(() => {
    const tabKeys = new Set(shellTabs.map((tab) => shellTabId(tab)))
    const viewTabMap: Record<string, string> = {
      library: 'library',
      discover: 'discover',
      settings: 'settings',
    }
    const needed = viewTabMap[view]
    if (needed && !tabKeys.has(needed)) {
      goHome()
      return
    }
    if (
      view === 'run' &&
      shellTabRef &&
      !tabKeys.has(`app:${shellTabRef}`)
    ) {
      clearShellTab()
      goHome()
    }
  }, [shellTabs, view, shellTabRef, goHome, clearShellTab])
  const primaryAppSlot = useMemo(
    () => getPrimaryAppSlot(shellTabs),
    [shellTabs],
  )

  const activePresetId = activeApp?.presetId ?? null

  useEffect(() => {
    if (view !== 'settings') setSettingsImmersed(false)
  }, [view])

  const svMobile = useSyncExternalStore(
    subscribeSessionViewsMobile,
    getSessionViewsMobileSnapshot,
    getSessionViewsMobileSnapshot,
  )
  useEffect(() => {
    if (isHostUiDesktop()) {
      publishMobileInfoChrome(null)
      return () => {
        publishMobileInfoChrome(null)
      }
    }
    publishMobileInfoChrome({
      settingsBadge,
      onOpenSettings: () => {
        markOnboardingDone()
        clearShellTab()
        navigateView('settings')
      },
    })
    return () => {
      publishMobileInfoChrome(null)
    }
  }, [settingsBadge, navigateView, clearShellTab])

  useEffect(() => {
    bindChatHoldHost({
      openTarget: (target) => {
        markOnboardingDone()
        if (target.kind === 'voice') {
          publishSvChatScope(null)
          openVoiceChat()
          return true
        }
        if (target.kind === 'app') {
          publishSvChatScope(null)
          const app = apps.find((row) => row.id === target.appId)
          if (!app) return false
          void openStudio(app, { intent: 'edit', openChat: true })
          return true
        }
        publishSvChatScope({
          scopeKey: target.scopeKey,
          spacePath: target.spacePath,
          ...(target.title ? { title: target.title } : {}),
          ...(target.peerOrigin
            ? { peerOrigin: target.peerOrigin }
            : {}),
          ...(target.spaceId ? { spaceId: target.spaceId } : {}),
          ...(target.workspaceSlot
            ? { workspaceSlot: target.workspaceSlot }
            : {}),
        })
        openVoiceChat()
        return true
      },
      startVoiceListen: () => {
        startDockHoldSession()
      },
      endVoiceListen: () => {
        endDockHoldSession()
      },
      startStudioListen: () => {
        requestStudioComposerVoiceArm()
      },
      endStudioListen: () => {
        endDockHoldSession()
      },
      onScopeError: (reason) => {
        if (reason === 'missing_space_path') {
          setShellNavToast(t('chrome.chatHold.scopeMissingPath'))
          return
        }
        setShellNavToast(t('chrome.chatHold.scopeMissingIds'))
      },
    })
    return () => bindChatHoldHost(null)
  }, [apps, openChatsList, openVoiceChat, openStudio, t])

  const peerSpaceSurface = useSyncExternalStore(
    subscribePeerSpaceSurface,
    getPeerSpaceSurface,
    getPeerSpaceSurface,
  )
  const conversationOpenTick = useSyncExternalStore(
    subscribeConversationOpen,
    getConversationOpenTick,
    getConversationOpenTick,
  )
  const conversationOpenHandledRef = useRef(0)
  useEffect(() => {
    if (!conversationOpenTick) return
    if (conversationOpenHandledRef.current === conversationOpenTick) return
    conversationOpenHandledRef.current = conversationOpenTick
    // Node dual-mode: 对话席 = scoped VoiceChat, never host chats list.
    if (!ensureSvChatScopeFromPeerSurface(getPeerSpaceSurface())) return
    openVoiceChat()
  }, [conversationOpenTick, openVoiceChat])
  const surfaceOpenTick = useSyncExternalStore(
    subscribeSurfaceOpen,
    getSurfaceOpenTick,
    getSurfaceOpenTick,
  )
  const surfaceOpenHandledRef = useRef(0)
  useEffect(() => {
    if (!surfaceOpenTick) return
    if (surfaceOpenHandledRef.current === surfaceOpenTick) return
    surfaceOpenHandledRef.current = surfaceOpenTick
    navigateView('run', 'push', { presentation: 'workbench' })
  }, [surfaceOpenTick, navigateView])
  const hostChatSheetOpen = useSyncExternalStore(
    subscribeHostChatSheet,
    readHostChatSheet,
    () => false,
  )

  // Keep seat highlight aligned with the host page (back / deep links).
  useEffect(() => {
    if (!svMobile.active) return
    if (hostChatSheetOpen) {
      if (svMobile.seat !== 'conversation') {
        setSessionViewsMobileSeat('conversation')
      }
      return
    }
    const fromView = seatForHostView(view)
    if (fromView && fromView !== svMobile.seat) {
      setSessionViewsMobileSeat(fromView)
    }
  }, [
    hostChatSheetOpen,
    svMobile.active,
    svMobile.seat,
    view,
    librarySurface,
    libraryDetailAppId,
  ])
  const hostNavSurface =
    !playerBuild &&
    shouldShowBottomNav({
      view,
      activeAppId: activeId,
      activePresetId,
      shellTabRef,
      shellTabAppId,
      tabs: shellTabs,
      presentation: view === 'run' ? appPresentation : null,
    })
  const showSvModeSwitch =
    shouldShowSessionViewsModeSwitch(svMobile.active, view) &&
    !(view === 'run' && appPresentation === 'standalone')
  const showBottomNav =
    isHostUiDesktop() &&
    hostNavSurface &&
    !(view === 'settings' && settingsImmersed)
  const svSurfaceEnabled = Boolean(activeId || peerSpaceSurface)
  const selectSvSeat = (seat: SessionViewsMobileSeat) => {
    markOnboardingDone()
    setSessionViewsMobileSeat(seat)
    const host = hostViewForSeat(seat)
    if (host === 'home') {
      navigateView('home')
      return
    }
    if (host === 'chat') {
      // Same as requestOpenConversationSeat — node VoiceChat, not chats list.
      if (!ensureSvChatScopeFromPeerSurface(peerSpaceSurface)) return
      openVoiceChat()
      return
    }
    if (peerSpaceSurface) {
      requestOpenSurfaceSeat()
      return
    }
    if (activeId) openRun(activeId)
  }

  const homeSurfaceActive =
    hostChromeReady &&
    view !== 'studio' &&
    parkedAppIds.length === 0 &&
    (showBottomNav || view === 'scene' || view === 'home')

  const attachPrimarySlot = useCallback(
    (app: PocketApp, slotRef?: string) => {
      if (isHomeApp(app)) {
        clearShellTab()
        return
      }
      setLastAppId(app.id)
      if (!isArchived(app)) {
        pushRecentAppId(app.id)
        setRecentAppIds(listRecentAppIds())
      }
      const slot = primaryAppSlot
      if (slot) {
        setShellTabAppId(app.id)
        setShellTabRef(slotRef ?? slot.appId)
      } else {
        clearShellTab()
      }
    },
    [primaryAppSlot],
  )


  useAppHostBootIdle({
    view,
    refreshApps,
    openStudio,
    openChatsList,
    openVoiceChat,
    setHomeReload,
  })

  const {
    openRun,
    leaveStudioToBack,
    leaveStudioToRun,
    openConfirmedTrial,
    openStandalone,
    navigateViewRef,
  } = useAppOpenRun({
    t,
    playerBuild,
    view,
    pendingCreateId,
    navigateView,
    viewRef,
    activeId,
    activeIdRef,
    setActiveId,
    setActiveApp,
    setApps,
    activeAppRef,
    setAppPresentation,
    setShellNavError,
    setShellNavToast,
    setDrawLaunchAppId,
    setVoxelLaunchAppId,
    clearShellTab,
    attachPrimarySlot,
    goHome,
    popStudioChatThen,
    applyingHistoryRef,
    runStackDepthRef,
    studioStoreMissRef,
    studioOpenedFromRunRef,
    studioLeaveRevealRef,
    skipNextTrialConfirmRef,
    openStudio,
    playerReady,
    setPlayerReady,
    setRecentAppIds,
  })
  const {
    bootMessage,
    setBootMessage,
    bootError,
    setBootError,
    shareCandidates,
    setShareCandidates,
    pendingShareNative,
    setPendingShareNative,
    openComposeFromShare,
    openAppFromShare,
  } = useShareRouting({
    navigateView,
    setActiveId,
    setActiveApp,
    attachPrimarySlot,
    refreshApps,
    setAppPresentation,
    openStudio,
    t,
  })

  useEffect(() => {
    if (!showSvModeSwitch) return
    return pushOverlayBack(() => {
      setSessionViewsMobileSeat('nav')
      navigateViewRef.current('home')
      return true
    }, 'sv-seats-mode', { occludeNativePreview: false })
  }, [showSvModeSwitch, navigateViewRef])

  const recentAppsForBar = useMemo(() => {
    const unnamed = t('errors.db.unnamedApp')
    return recentAppIds
      .map((id) => {
        const app = apps.find(
          (a) =>
            a.id === id &&
            !isHomeApp(a) &&
            !isArchived(a) &&
            !isTrialApp(a),
        )
        return app
          ? { id: app.id, name: displayAppName(app.name, unnamed) }
          : null
      })
      .filter((x): x is { id: string; name: string } => Boolean(x))
    // locale (not t) — t identity churn must not bust parked HostSwipePage memo.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t tracked via locale
  }, [recentAppIds, apps, locale])
  const launcherAppCount = useMemo(
    () => filterVisibleLauncherApps(apps).length,
    [apps],
  )

  const immersive =
    view === 'home' ||
    view === 'scene' ||
    view === 'run' ||
    view === 'studio' ||
    view === 'project' ||
    view === 'discover' ||
    view === 'library' ||
    isCastDisplayView(view) ||
    (view === 'settings' && settingsImmersed)

  const desktopGrid = isDesktopGridEnabled()
  const onDesktopFocusView = (slotView: DesktopSlotView) => {
    markOnboardingDone()
    if (slotView.kind === 'home') {
      navigateView('home')
      return
    }
    if (slotView.kind === 'project') {
      clearShellTab()
      navigateView('project')
      return
    }
    if (slotView.kind === 'studio') {
      beginNewAppStudio()
      return
    }
    if (slotView.kind === 'library') {
      enterHomeManage()
      return
    }
    if (slotView.kind === 'discover') {
      openDiscover()
      return
    }
    if (slotView.kind === 'settings') {
      clearShellTab()
      navigateView('settings')
      return
    }
    if (slotView.kind === 'run') {
      openRun(slotView.appId)
    }
  }

  const openOverlaySettingsAway = useCallback<
    Parameters<typeof HostOverlays>[0]['onOpenSettingsAway']
  >((page) => {
    navigateViewRef.current('settings', 'push', { settingsPage: page })
  }, [])

  useEffect(() => {
    if (!isHostUiMobile()) {
      publishRootHostChatSurface('hidden')
      return
    }
    let surface: RootHostChatSurface = 'hidden'
    if (hostChatSheetOpen || view === 'chat') {
      surface = 'conversation'
    } else if (view === 'home' || view === 'scene') {
      surface = 'home-strip'
    }
    publishRootHostChatSurface(surface)
  }, [hostChatSheetOpen, view])

  const svChatScope = useSyncExternalStore(
    subscribeSvChatScope,
    readSvChatScope,
    () => null,
  )

  const hostTree = (
    <>
    <DockHoldSessionBind />
    <AppShellFrame
      immersive={immersive}
      settingsImmersed={view === 'settings' && settingsImmersed}
      settingsSurface={hostGroupedSheet(view)}
      statusBarFill={hostStatusBarFillMode(view)}
      showBottomNavBase={
        // Phone home has no LauncherDock; in-content .home-chat-dock owns
        // --safe-bottom. Still set has-bottom-nav so shell padding + wallpaper
        // elevated bottom paint do not leave a white home-indicator strip.
        desktopGrid
          ? false
          : showBottomNav ||
            (isHostUiMobile() && view === 'home')
      }
      nav={
        playerBuild || desktopGrid
          ? null
          : !isHostUiDesktop()
            ? null
            : (
                <LauncherDock
                  settingsBadge={settingsBadge}
                  activeShellTab={
                    view === 'project'
                      ? 'project'
                      : view === 'discover'
                        ? 'discover'
                        : view === 'settings'
                          ? 'settings'
                          : view === 'library'
                            ? 'library'
                            : view === 'home'
                              ? 'home'
                              : null
                  }
                  onOpenSlot={(id) => {
                    if (id === 'project') {
                      markOnboardingDone()
                      clearShellTab()
                      navigateView('project')
                      return
                    }
                    if (id === 'manage') {
                      markOnboardingDone()
                      enterHomeManage()
                      return
                    }
                    if (id === 'discover') {
                      markOnboardingDone()
                      openDiscover()
                      return
                    }
                    markOnboardingDone()
                    clearShellTab()
                    navigateView('settings')
                  }}
                />
              )
      }
    >
      {showSvModeSwitch ? (
        <SessionViewsModeSwitch
          mode={
            sessionViewsModeFromSeat(
              seatForHostView(view) ??
                svMobile.seat,
            ) ?? 'conversation'
          }
          runEnabled={svSurfaceEnabled}
          onChange={(mode) => selectSvSeat(mode)}
        />
      ) : null}
      <ChatHoldOverlay />
      <HostChatContextSheet
        open={hostChatSheetOpen}
        svChatScope={svChatScope}
        onClose={closeVoiceChat}
        onGoSettings={(settingsPage) => {
          clearShellTab()
          navigateView('settings', 'push', {
            settingsPage: settingsPage || 'ai',
          })
        }}
        onOpenCreate={(appId) => void openHomeHandoffApp(appId)}
        lastApp={recentAppsForBar[0] ?? null}
        lookupApp={(id) => {
          const app = apps.find((a) => a.id === id)
          if (!app) return null
          return {
            name: displayAppName(app.name, t('errors.db.unnamedApp')),
            icon: app.icon,
          }
        }}
        launcherAppCount={launcherAppCount}
      />
      {isHostUiMobile() ? (
        <RootHostChatComposer onOpenVoiceChat={openVoiceChat} />
      ) : null}
      <main
        className={[
          immersive ? 'main-immersive' : '',
          !playerBuild && isSwipeableHostView(view)
            ? 'shell-main-live-pager'
            : '',
        ]
          .filter(Boolean)
          .join(' ') || undefined}
      >
        {shellNavError ? (
          <Notice tone="error" flush>
            {shellNavError}
          </Notice>
        ) : null}
        <HostToast
          message={shellNavToast}
          overApp
          onDismiss={() => setShellNavToast('')}
        />
        <PortHostNoticeHost />
        {playerBuild ? null : (
          <LightAppInvokeNoticeHost
            activeStudioAppId={view === 'studio' ? activeId : null}
            onFix={({ appId, seedDraft }) => {
              void (async () => {
                const app = await getApp(appId)
                if (!app) return
                openStudio(app, {
                  intent: 'edit',
                  openChat: true,
                  seedDraft,
                  autoSubmit: true,
                })
              })()
            }}
          />
        )}
        <AppRouter
          view={view}
          t={t}
          inviteBusy={inviteBusy}
          inviteError={inviteError}
          setInviteError={setInviteError}
          setInviteBusy={setInviteBusy}
          loginFactorFlags={loginFactorFlags}
          seatNotice={seatNotice}
          accountCloud={inviteAccountCloud}
          onInviteLegalChange={(checked) => {
            if (checked) setInviteLegalEpoch((n) => n + 1)
          }}
          navigateView={navigateView}
          settings={settings}
          goHome={goHome}
          apps={apps}
          recentAppsForBar={recentAppsForBar}
          pendingCreateId={pendingCreateId}
          pendingDraftApp={pendingDraftApp}
          openRun={openRun}
          leaveStudioToRun={leaveStudioToRun}
          leaveStudioToBack={leaveStudioToBack}
          openStudio={openStudio}
          activeId={activeId}
          appPresentation={appPresentation}
          runReloadToken={runReloadToken}
          openStandalone={openStandalone}
          refreshApps={refreshApps}
          openConfirmedTrial={openConfirmedTrial}
          clearShellTab={clearShellTab}
          setHomeReload={setHomeReload}
          libraryDetailAppId={libraryDetailAppId}
          librarySurface={librarySurface}
          libraryPane={libraryPane}
          libraryPermissionAppId={libraryPermissionAppId}
          drawLaunchAppId={drawLaunchAppId}
          setDrawLaunchAppId={setDrawLaunchAppId}
          voxelLaunchAppId={voxelLaunchAppId}
          setVoxelLaunchAppId={setVoxelLaunchAppId}
          openLibrary={openLibrary}
          openVoiceChat={openVoiceChat}
          openLibraryDetail={openLibraryDetail}
          closeLibraryDetail={closeLibraryDetail}
          openLibraryPane={openLibraryPane}
          openLibraryPermissionApp={openLibraryPermissionApp}
          closeLibraryPermissionApp={closeLibraryPermissionApp}
          closeLibraryPane={closeLibraryPane}
          bootMessage={bootMessage}
          bootError={bootError}
          setBootMessage={setBootMessage}
          setBootError={setBootError}
          setSettings={setSettings}
          setSettingsImmersed={setSettingsImmersed}
          beginNewAppStudio={beginNewAppStudio}
          activeApp={activeApp}
          studioSessions={studioSessions}
          parkSession={parkSession}
          parkStudioSessionReconcile={parkStudioSessionReconcile}
          confirmParkIfNeeded={confirmParkIfNeeded}
          applyParkSessionState={applyParkSessionState}
          dropSession={dropSession}
          parkIfLiveElseDropSession={parkIfLiveElseDropSession}
          parkIfLiveElseDropSessionExplicit={parkIfLiveElseDropSessionExplicit}
          handleStudioAppChange={handleStudioAppChange}
          handlePendingCreateCommitStart={handlePendingCreateCommitStart}
          handlePendingCreateCommitted={handlePendingCreateCommitted}
          setPendingCreateId={setPendingCreateId}
          setActiveApp={setActiveApp}
          setActiveId={setActiveId}
          committingCreateIdRef={committingCreateIdRef}
          playerReady={playerReady}
        />
      </main>
      {!playerBuild && shareCandidates && pendingShareNative ? (
        <ShareReceiverPicker
          candidates={shareCandidates}
          onSelect={(c) => {
            const native = pendingShareNative
            if (!native) return
            if (c.kind === 'hostCompose') {
              void openComposeFromShare(native)
            } else {
              openAppFromShare(c.appId, native)
            }
          }}
          onCancel={() => {
            clearPendingShare()
            setPendingShareNative(null)
            setShareCandidates(null)
            setBootMessage('')
            navigateView('scene', 'replace')
          }}
        />
      ) : null}
      <GatewayConfirmHost />
      {playerBuild ? null : <MineDevicePickModal />}
      {playerBuild ? null : <MineSlotSwitchBar />}
      {playerBuild ? null : <MineSensorConsentModal />}
      {playerBuild ? null : <SessionDataConsentModal />}
      {playerBuild ? null : <StudioHttpGatewayModal />}
      {playerBuild ? null : <StudioLiveLimitHost />}
      {playerBuild ? null : <TrialConfirmHost />}
      <HostDialogHost />
      {playerBuild ? null : <LegalConsentPrompt />}
      {playerBuild ? null : (
        <IntlFirstSetup
          onOpenSettings={(page) => {
            navigateView('settings', 'push', { settingsPage: page })
          }}
          onOpenAccount={() =>
            navigateView('settings', 'push', {
              settingsPage: 'online-account',
            })
          }
          onOpenByok={() =>
            navigateView('settings', 'push', { settingsPage: 'ai' })
          }
        />
      )}
      {playerBuild ? null : (
        <ChannelGuideHost
          visible={
            homeSurfaceActive && (view === 'home' || view === 'scene')
          }
          onOpenLogin={() =>
            navigateView('settings', 'push', {
              settingsPage: 'online-account',
            })
          }
          onOpenByok={() =>
            navigateView('settings', 'push', { settingsPage: 'ai' })
          }
        />
      )}
      {playerBuild ? null : <AppUpdatePromptHost />}
      <AppReportHost
        onGoLogin={() => {
          navigateViewRef.current('settings', 'push', {
            settingsPage: 'online-account',
          })
        }}
      />
      {playerBuild ? null : (
        <ScreenshotFeedbackHost
          onGoLogin={() => {
            navigateViewRef.current('settings', 'push', {
              settingsPage: 'online-account',
            })
          }}
          onOpenStudioFromScreenshot={({ appId, screenshotDataUrl }) => {
            void (async () => {
              const app =
                activeApp &&
                activeApp.id === appId &&
                Object.keys(activeApp.files || {}).length > 0
                  ? activeApp
                  : await getApp(appId)
              if (!app) return
              const images: PickedImage[] = []
              if (screenshotDataUrl) {
                const img = await pickedImageFromDataUrl(screenshotDataUrl)
                if (img) images.push(img)
              }
              openStudio(app, {
                openChat: true,
                seedDraft: t('settings.userFeedback.chip.studio.draft'),
                seedImages: images,
              })
            })()
          }}
        />
      )}
      <HostOverlays
        settingsOpen={view === 'settings'}
        onOpenSettingsAway={openOverlaySettingsAway}
      />
      <CallAlertHost />
      <CapabilityPackEnableHost />
      {playerBuild ? null : (
        <HostDataRepairGate
          enabled
          onRepaired={() => {
            void refreshApps()
          }}
        />
      )}
      {playerBuild ? null : (
        <HostCapabilitySheet
          suppressed={view === 'settings'}
          onLogin={() => {
            // Same destination as ChannelGuide / language continue — not invite.
            navigateView('settings', 'push', {
              settingsPage: 'online-account',
            })
          }}
          onOpenSettings={() => {
            navigateView('settings', 'push', { settingsPage: 'speech' })
          }}
          onOpenByok={() => {
            navigateView('settings', 'push', { settingsPage: 'ai' })
          }}
          onOpenMine={() => {
            navigateView('settings', 'push', {
              settingsPage: onlineConnectionSettingsVisible()
                ? 'online-connection'
                : 'online-account',
            })
          }}
          onOpenAccount={() => {
            navigateView('settings', 'push', { settingsPage: 'online-account' })
          }}
        />
      )}
      {!playerBuild &&
      firstRunInvitation &&
      homeSurfaceActive &&
      (view === 'home' || view === 'scene') ? (
        <FirstRunInvite
          invitation={firstRunInvitation}
          onChip={(id) => {
            if (id === 'voice' || id === 'text') {
              settleSpeechIoFirstRun(id)
              return
            }
            if (id === 'download') {
              dismissOnDevicePrompt()
              navigateView('ondevice-setup', 'replace')
              return
            }
            if (id === 'later') {
              dismissOnDevicePrompt()
              return
            }
            const seedKey = FIRST_RUN_SEED_KEYS[id]
            beginNewAppStudio(
              seedKey ? { seedDraft: t(seedKey) } : undefined,
            )
          }}
          onDismiss={() => {
            if (firstRunInvitation.kind === 'speechIo') {
              settleSpeechIoFirstRun('text')
              return
            }
            if (firstRunInvitation.kind === 'ondevice') {
              dismissOnDevicePrompt()
              return
            }
            markFirstRunDone()
            markCreateGuideDone()
          }}
        />
      ) : null}
      <BuildBadge />
      <ShellDebugHud
        view={view}
        presentation={appPresentation}
        activeId={activeId}
        runStackDepth={runStackDepthRef.current}
      />
    </AppShellFrame>
    </>
  )

  if (desktopGrid) {
    return (
      <DesktopCompositor
        hostView={view}
        activeAppId={view === 'run' ? activeId : null}
        activeAppTitle={view === 'run' ? activeApp?.name ?? null : null}
        onFocusView={onDesktopFocusView}
        onReloadRun={(appId) => {
          setRunReloadByApp((m) => ({
            ...m,
            [appId]: (m[appId] ?? 0) + 1,
          }))
          setRunReloadToken((n) => n + 1)
        }}
        onEditRun={(appId) => {
          void (async () => {
            const app =
              apps.find((row) => row.id === appId) ?? (await getApp(appId))
            if (!app) return
            openStudio(app, { intent: 'edit', openChat: true })
          })()
        }}
        resolveRunApp={(appId) => {
          const app =
            apps.find((row) => row.id === appId) ??
            (activeApp?.id === appId ? activeApp : null)
          if (!app) return { name: appId, icon: null }
          return { name: app.name, icon: app.icon ?? null }
        }}
        renderRunSurface={({ appId, surfaceActive }) => (
          <RunView
            appId={appId}
            onBack={goHome}
            onGoSettings={(page) => {
              if (isPlayerBuild()) return
              clearShellTab()
              navigateView('settings', 'push', {
                settingsPage: page || 'ai',
              })
            }}
            presentation={appPresentation}
            reloadToken={runReloadByApp[appId] ?? 0}
            onEnterLandscape={() => openStandalone(appId)}
            onAppPatched={() => {
              markHostCatalogDirty()
              void refreshApps()
            }}
            paneActive
            surfaceActive={surfaceActive}
            hideHostExit={isPlayerBuild()}
          />
        )}
        settingsBadge={settingsBadge}
      >
        {hostTree}
      </DesktopCompositor>
    )
  }
  return hostTree
}
