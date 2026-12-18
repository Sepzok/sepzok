import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import { settingsPageWithoutOfficialAccount } from '../lib/cloud/officialNetwork.ts'
import { getApp } from '../lib/db'
import { resolveStudioStoreMiss } from '../lib/lazyCreate.ts'
import { enterHomeManage } from '../lib/library/homeManage.ts'
import {
  resolveLibraryOpenTarget,
  type LibraryShelf,
} from '../lib/libraryShelf.ts'
import { discoverPaneFromHistory } from '../lib/discoverNav.ts'
import {
  backOrHome,
  leaveHostLauncherToHome,
  bindPopstate,
  canHistoryPeel,
  goHomeHistoryAction,
  nextRunStackDepth,
  pushPocketView,
  readPocketHistoryState,
  replacePocketView,
  resolveRunResumeAppId,
  isStudioHistoryTop,
  resolveStudioLeaveToHomeAction,
  shouldReplaceHomeAfterStudioPeel,
  librarySurfaceFromExtras,
  libraryPaneFromExtras,
  isLibrarySurface,
  type LibraryPane,
  type LibrarySurface,
  type PocketHistoryExtras,
  type PocketHistoryView,
} from '../lib/navHistory'
import type { AppPresentation } from '../lib/appSurface'
import {
  assertVoiceChatOpenNavigation,
  voiceChatOpenNavigation,
} from '../lib/voiceChat/openVoiceChatNav.ts'
import { reportShellDebug } from '../lib/diagnostics/shellDebug'
import {
  beginHostPagePerf,
  currentHostPagePerf,
  markHostPagePerf,
} from '../lib/diagnostics/hostPagePerf'
import {
  captureBackTrace,
  installBackDump,
  nextBackSeq,
  rememberLastBack,
  type ZaogetBackWindow,
} from '../lib/backTrace'
import {
  dismissTopOverlay,
  lastOverlayDismissed,
  lastOverlaySkipped,
  overlayBackDepth,
  overlayBackLabels,
} from '../lib/overlayBack'
import {
  settleFirstRunIfInviteClosed,
} from '../lib/firstRun/state.ts'
import {
  completeFirstRunOwnPath,
  isFirstRunConnectPending,
} from '../lib/firstRun/connect.ts'
import { resolvePostWelcomeView } from '../lib/ondevice/setupState.ts'
import { resolvePlayerAwareBootNavigation } from '../lib/player/boot.ts'
import { isPlayerBuild } from '../lib/player/mode.ts'
import {
  appViewFromHistoryView,
  bootLastSession,
  lastSessionRunStackDepth,
  markLastSessionBootStable,
  persistLastSession,
  seedLastSessionHistory,
  type LastSession,
} from '../lib/lastSession'
import { registerHostBackInner } from '../lib/hostBackGate'
import { getLastAppId, markOnboardingDone } from '../lib/settings'
import { isE2eLoginSurface } from '../lib/e2eQuery.ts'
import { rememberLoginReturn } from '../lib/firstRun/loginReturn.ts'
import { pulseHostUi } from '../lib/hostUiLane.ts'
import { isHostLauncherAppView } from '../lib/shellPager/shellPager.ts'
import { consumeHostCatalogDirty } from '../lib/hostCatalogDirty.ts'
import {
  asHostLauncherKind,
  primeHostLauncherExit,
} from '../lib/hostLauncherTransition.ts'
import type { AppView, HostShellView, PocketApp } from '../types'
import {
  castDisplayHostViewId,
  isCastDisplayView,
} from '../lib/castBridge.ts'
import { isHostPluginView } from '../lib/hostPluginViews.ts'
import { clearPeerSpaceSurface, getPeerSpaceSurface } from '../lib/mineBridge.ts'
import { publishSvChatScope } from '../lib/mobile/svChatScope.ts'
import { publishHostChatSheet, readHostChatSheet } from '../lib/mobile/hostChatSheet.ts'
import { isHostUiMobile } from '../lib/hostUiKind.ts'
import {
  getSessionViewsMobileSnapshot,
  leaveSessionViewsMobileHost,
} from '../lib/sessionViews/mobileSeats.ts'
import { guardHostExitWithLiveStudio } from '../lib/studio/exitGuard.ts'

export function toHistoryView(view: HostShellView): PocketHistoryView | string {
  if (view === 'home') return 'scene'
  if (
    view === 'invite' ||
    view === 'invite-handoff' ||
    view === 'ondevice-setup'
  ) {
    return 'onboarding'
  }
  if (view === 'discover') return 'discover'
  return view
}

export function resolveBootNavigation(): {
  view: AppView
  session: LastSession | null
} {
  const playerBoot = resolvePlayerAwareBootNavigation()
  if (playerBoot) return playerBoot
  if (isE2eLoginSurface()) return { view: 'invite', session: null }
  const welcome = resolvePostWelcomeView()
  if (welcome === 'onboarding') return { view: welcome, session: null }
  try {
    settleFirstRunIfInviteClosed()
  } catch {
    /* stub / missing cloud surface — home still opens */
  }
  const restored = bootLastSession()
  if (!restored) return { view: welcome, session: null }
  return {
    view: restored.view === 'home' ? 'scene' : restored.view,
    session: restored,
  }
}

export function initialAppView(): AppView {
  return resolveBootNavigation().view
}

function persistLiveSession(input: {
  view: AppView
  extras?: PocketHistoryExtras
  presentation?: 'workbench' | 'standalone'
  appId?: string | null
  libraryDetailAppId?: string | null
  immediate?: boolean
}): void {
  const hist = readPocketHistoryState()
  const view = input.view
  persistLastSession({
    view,
    appId:
      view === 'run' || view === 'studio'
        ? input.extras?.appId ?? input.appId ?? hist?.appId ?? null
        : null,
    presentation:
      view === 'run'
        ? input.extras?.presentation ??
          input.presentation ??
          hist?.presentation ??
          null
        : null,
    settingsPage: null,
    libraryDetailAppId: null,
    discoverPane: null,
  }, { immediate: input.immediate === true })
}

export function useAppNavigation(opts: {
  setActiveId: Dispatch<SetStateAction<string | null>>
  setActiveApp: Dispatch<SetStateAction<PocketApp | null>>
  clearShellTab: () => void
  refreshApps: () => Promise<void>
  setHomeReload: Dispatch<SetStateAction<number>>
  setShellNavError: Dispatch<SetStateAction<string>>
  activeId: string | null
  activeApp: PocketApp | null
  studioStoreMissRef?: MutableRefObject<{
    pendingCreateId: string | null
    memoryAppFor: (id: string) => PocketApp | null
  }>
}) {
  const {
    setActiveId,
    setActiveApp,
    clearShellTab,
    refreshApps,
    setHomeReload,
    setShellNavError,
    activeId,
    activeApp,
    studioStoreMissRef,
  } = opts

  const bootNavRef = useRef(resolveBootNavigation())
  const bootSessionRef = useRef<LastSession | null>(bootNavRef.current.session)
  const [view, setView] = useState<HostShellView>(() => bootNavRef.current.view)
  const viewRef = useRef(view)
  viewRef.current = view
  const applyingHistoryRef = useRef(false)
  const afterStudioChatPopRef = useRef<(() => void) | null>(null)
  const runStackDepthRef = useRef(lastSessionRunStackDepth(bootSessionRef.current))
  const activeIdRef = useRef<string | null>(null)
  activeIdRef.current = activeId

  const [appPresentation, setAppPresentation] = useState<AppPresentation>(() =>
    bootSessionRef.current?.presentation === 'standalone'
      ? 'standalone'
      : 'workbench',
  )
  const appPresentationRef = useRef(appPresentation)
  appPresentationRef.current = appPresentation
  const [libraryDetailAppId, setLibraryDetailAppId] = useState<string | null>(
    () => bootSessionRef.current?.libraryDetailAppId ?? null,
  )
  const libraryDetailAppIdRef = useRef(libraryDetailAppId)
  libraryDetailAppIdRef.current = libraryDetailAppId
  const [librarySurface, setLibrarySurface] = useState<LibrarySurface>('manage')
  const librarySurfaceRef = useRef(librarySurface)
  librarySurfaceRef.current = librarySurface
  const [libraryPane, setLibraryPane] = useState<LibraryPane | null>(null)
  const libraryPaneRef = useRef(libraryPane)
  libraryPaneRef.current = libraryPane
  const [libraryPermissionAppId, setLibraryPermissionAppId] = useState<
    string | null
  >(null)
  const libraryPermissionAppIdRef = useRef(libraryPermissionAppId)
  libraryPermissionAppIdRef.current = libraryPermissionAppId

  const navigateView = useCallback(
    (
      next: HostShellView,
      mode: 'push' | 'replace' = 'push',
      extras?: PocketHistoryExtras,
    ) => {
      if (isCastDisplayView(next) && !castDisplayHostViewId()) {
        return
      }
      if (next === 'chat') {
        assertVoiceChatOpenNavigation(extras)
        clearShellTab()
        if (isHostUiMobile()) {
          publishHostChatSheet(true)
          return
        }
      }
      if (next === 'settings' && extras?.settingsPage) {
        const page = settingsPageWithoutOfficialAccount(extras.settingsPage)
        if (page !== extras.settingsPage) {
          extras = {
            ...extras,
            settingsPage: page as PocketHistoryExtras['settingsPage'],
          }
        }
      }
      const prevView = viewRef.current
      if (next === 'settings' && extras?.settingsPage === 'online-account') {
        rememberLoginReturn({
          view: prevView,
          appId: extras.appId ?? activeIdRef.current,
          presentation: extras.presentation ?? appPresentationRef.current,
        })
      }
      let historyMode: 'push' | 'replace' | null = null
      if (!applyingHistoryRef.current) {
        const hist = toHistoryView(next)
        if (mode === 'replace') {
          replacePocketView(hist, extras)
          historyMode = 'replace'
        } else if (next !== prevView) {
          pushPocketView(hist, extras)
          historyMode = 'push'
        } else if (extras) {
          pushPocketView(hist, extras)
          historyMode = 'push'
        }
      }
      if (historyMode) {
        runStackDepthRef.current = nextRunStackDepth(
          runStackDepthRef.current,
          toHistoryView(prevView),
          toHistoryView(next),
          historyMode,
        )
      } else if (toHistoryView(next) !== 'run') {
        runStackDepthRef.current = 0
      }
      if (next === 'library') {
        if (isLibrarySurface(extras?.librarySurface)) {
          setLibrarySurface(extras.librarySurface)
        } else if (!extras?.libraryDetailAppId && !extras?.libraryPane) {
          setLibrarySurface('manage')
        }
        if (extras) {
          setLibraryPane(libraryPaneFromExtras(extras))
          const permId = extras.libraryPermissionAppId
          setLibraryPermissionAppId(
            typeof permId === 'string' && permId ? permId : null,
          )
          if ('libraryDetailAppId' in extras) {
            const detailId = extras.libraryDetailAppId
            setLibraryDetailAppId(
              typeof detailId === 'string' && detailId ? detailId : null,
            )
          }
        }
      } else if (next === 'chat') {
        setLibraryDetailAppId(null)
        setLibraryPane(null)
        setLibraryPermissionAppId(null)
      } else if (next === 'scene' || next === 'home') {
        // Leave chats keep-alive as manage without a detail — otherwise the
        // parked library stays on the chats list and the next VoiceChat open
        // flashes that list under the enter sheet.
        setLibraryDetailAppId(null)
        setLibrarySurface('manage')
        setLibraryPane(null)
        setLibraryPermissionAppId(null)
      } else {
        setLibraryPane(null)
        setLibraryPermissionAppId(null)
      }
      pulseHostUi('navigate')
      if (!currentHostPagePerf()) {
        beginHostPagePerf({
          via: 'navigate',
          from: prevView,
          to: next,
          view: next,
        })
      }
      markHostPagePerf('navigate', {
        from: prevView,
        to: next,
        historyMode: historyMode ?? 'none',
      })
      setView(next)
      if (!applyingHistoryRef.current) {
        persistLiveSession({
          view: next,
          extras,
          presentation: extras?.presentation ?? appPresentationRef.current,
          appId: extras?.appId ?? activeIdRef.current,
          libraryDetailAppId:
            extras?.libraryDetailAppId ?? libraryDetailAppIdRef.current,
        })
      }
    },
    [],
  )

  useEffect(() => {
    const restored = bootSessionRef.current
    if (
      restored &&
      (restored.view === 'home' ? 'scene' : restored.view) === viewRef.current
    ) {
      seedLastSessionHistory(restored)
      runStackDepthRef.current = lastSessionRunStackDepth(restored)
      return
    }
    if (!readPocketHistoryState()) {
      replacePocketView(toHistoryView(viewRef.current))
    }
  }, [])

  useEffect(() => {
    return bindPopstate((state) => {
      const afterStudioChatPop = afterStudioChatPopRef.current
      if (afterStudioChatPop) {
        afterStudioChatPopRef.current = null
        applyingHistoryRef.current = false
        afterStudioChatPop()
        return
      }
      applyingHistoryRef.current = true
      const prevView = viewRef.current
      const prevPresentation = appPresentationRef.current
      const v = state?.view
      const nextPresentation =
        state?.presentation === 'standalone' ||
        state?.presentation === 'workbench'
          ? state.presentation
          : v === 'run'
            ? 'workbench'
            : null
      if (nextPresentation) {
        setAppPresentation(nextPresentation)
      }
      beginHostPagePerf({
        via: 'navigate',
        from: prevView,
        to: typeof v === 'string' ? v : 'unknown',
        view: typeof v === 'string' ? v : undefined,
      })
      markHostPagePerf('popstate', {
        from: prevView,
        to: v ?? null,
      })
      reportShellDebug({
        phase: 'popstate',
        appId:
          typeof state?.appId === 'string' ? state.appId : activeIdRef.current || undefined,
        data: {
          fromView: prevView,
          toView: v ?? null,
          fromPresentation: prevPresentation,
          toPresentation: nextPresentation,
          depth: runStackDepthRef.current,
        },
      })
      if (
        prevView === 'run' &&
        prevPresentation === 'standalone' &&
        nextPresentation === 'workbench'
      ) {
        reportShellDebug({
          phase: 'landscape_peel',
          message: 'standalone → workbench',
          appId:
            typeof state?.appId === 'string'
              ? state.appId
              : activeIdRef.current || undefined,
        })
      }
      if (v === 'studio-chat') {
        setView('studio')
        setLibraryDetailAppId(null)
        runStackDepthRef.current = nextRunStackDepth(
          runStackDepthRef.current,
          toHistoryView(prevView),
          'studio',
          'pop',
        )
      } else if (v === 'run') {
        const resumeId = resolveRunResumeAppId({
          historyAppId: state?.appId,
          activeId: activeIdRef.current,
          lastAppId: getLastAppId(),
        })
        if (!resumeId) {
          setView('scene')
          setAppPresentation('workbench')
          setLibraryDetailAppId(null)
          setActiveId(null)
          runStackDepthRef.current = 0
        } else {
          setActiveId(resumeId)
          setView('run')
          setLibraryDetailAppId(null)
          runStackDepthRef.current = nextRunStackDepth(
            runStackDepthRef.current,
            toHistoryView(prevView),
            'run',
            'pop',
          )
          if (nextPresentation === 'workbench') {
            reportShellDebug({
              phase: 'landscape_gate',
              message: 'resume workbench layer',
              appId: resumeId,
            })
          }
        }
      } else if (v === 'chat' && isHostUiMobile()) {
        setView('scene')
        publishHostChatSheet(true)
        runStackDepthRef.current = nextRunStackDepth(
          runStackDepthRef.current,
          toHistoryView(prevView),
          'scene',
          'pop',
        )
        if (!applyingHistoryRef.current) {
          replacePocketView('scene')
        }
      } else if (
        v === 'library' ||
        v === 'chat' ||
        v === 'discover' ||
        v === 'settings' ||
        v === 'studio' ||
        v === 'scene' ||
        v === 'onboarding' ||
        isHostPluginView(v)
      ) {
        setView(v)
        runStackDepthRef.current = nextRunStackDepth(
          runStackDepthRef.current,
          toHistoryView(prevView),
          v,
          'pop',
        )
        if (v === 'library') {
          const detailId = state?.libraryDetailAppId
          setLibraryDetailAppId(
            typeof detailId === 'string' && detailId ? detailId : null,
          )
          setLibrarySurface(librarySurfaceFromExtras(state))
          setLibraryPane(libraryPaneFromExtras(state))
          const permId = state?.libraryPermissionAppId
          setLibraryPermissionAppId(
            typeof permId === 'string' && permId ? permId : null,
          )
        } else {
          setLibraryDetailAppId(null)
          setLibraryPane(null)
          setLibraryPermissionAppId(null)
        }
      } else if (v === 'home') {
        setView('scene')
        setLibraryDetailAppId(null)
        setLibrarySurface('manage')
        setLibraryPane(null)
        setLibraryPermissionAppId(null)
        runStackDepthRef.current = 0
      } else {
        setView('scene')
        setAppPresentation('workbench')
        setLibraryDetailAppId(null)
        setLibrarySurface('manage')
        setLibraryPane(null)
        setLibraryPermissionAppId(null)
        runStackDepthRef.current = 0
      }
      queueMicrotask(() => {
        applyingHistoryRef.current = false
      })
      persistLiveSession({
        view: appViewFromHistoryView(v),
        extras: state ?? undefined,
        presentation: nextPresentation ?? appPresentationRef.current,
        appId: state?.appId ?? activeIdRef.current,
        libraryDetailAppId:
          v === 'library'
            ? typeof state?.libraryDetailAppId === 'string'
              ? state.libraryDetailAppId
              : null
            : null,
      })
    })
  }, [setActiveId])

  const openDiscover = () => {
    clearShellTab()
    setLibraryDetailAppId(null)
    if (viewRef.current === 'discover') {
      if (!applyingHistoryRef.current) {
        replacePocketView('discover', {
          discoverPane: discoverPaneFromHistory(readPocketHistoryState()),
        })
      }
      return
    }
    navigateView('discover', 'push', { discoverPane: 'menu' })
  }

  const openLibrary = (shelf: LibraryShelf | string = 'mine-apps') => {
    clearShellTab()
    const target = resolveLibraryOpenTarget(String(shelf))
    if (target.kind === 'settings') {
      navigateView('settings', 'push', { settingsPage: target.page })
      return
    }
    if (target.kind === 'discover') {
      openDiscover()
      return
    }
    enterHomeManage()
  }

  const openLibrarySurface = useCallback((surface: LibrarySurface) => {
    const extras: PocketHistoryExtras = { librarySurface: surface }
    setLibrarySurface(surface)
    if (surface !== 'manage') {
      setLibraryPane(null)
      setLibraryPermissionAppId(null)
    }
    if (viewRef.current === 'library') {
      if (!applyingHistoryRef.current) replacePocketView('library', extras)
      return
    }
    navigateView('library', 'push', extras)
  }, [navigateView])

  /** Open the host chats list (VirtualHostList) — not VoiceChat / SV conversation. */
  const openChatsList = useCallback(() => {
    clearShellTab()
    setLibraryDetailAppId(null)
    openLibrarySurface('chats')
  }, [clearShellTab, openLibrarySurface])

  /**
   * Open AI 对话输入页。首页对话是一条连续线：进入不清历史，
   * 「新对话」由页内按钮显式触发（见 store.startNewVoiceChatSegment）。
   */
  const openVoiceChat = useCallback(() => {
    clearShellTab()
    const target = voiceChatOpenNavigation()
    assertVoiceChatOpenNavigation()
    if (target.mode !== 'sheet') {
      throw new Error('voice_chat_open_requires_sheet')
    }
    publishHostChatSheet(true)
  }, [clearShellTab])

  const closeVoiceChat = useCallback(() => {
    if (readHostChatSheet()) {
      publishHostChatSheet(false)
      return
    }
    const cur = readPocketHistoryState()
    if (cur?.view === 'chat' && canHistoryPeel()) {
      history.back()
      return
    }
    if (!applyingHistoryRef.current) {
      backOrHome(() => navigateView('scene', 'replace'))
    }
  }, [navigateView])

  const bootChatSheetRef = useRef(view === 'chat')
  useEffect(() => {
    if (!bootChatSheetRef.current) return
    bootChatSheetRef.current = false
    publishHostChatSheet(true)
    navigateView('scene', 'replace')
  }, [navigateView])

  const openLibraryDetail = useCallback(
    (appId: string) => {
      const id = appId.trim()
      if (!id) return
      setLibraryDetailAppId(id)
      navigateView('library', 'push', {
        libraryDetailAppId: id,
        librarySurface: librarySurfaceRef.current,
        ...(libraryPaneRef.current
          ? { libraryPane: libraryPaneRef.current }
          : {}),
      })
    },
    [navigateView],
  )

  const closeLibraryDetail = useCallback(() => {
    const cur = readPocketHistoryState()
    if (cur?.view === 'library' && cur.libraryDetailAppId) {
      history.back()
      return
    }
    setLibraryDetailAppId(null)
    if (!applyingHistoryRef.current) {
      replacePocketView('library', {
        librarySurface: librarySurfaceRef.current,
        ...(libraryPaneRef.current
          ? { libraryPane: libraryPaneRef.current }
          : {}),
      })
    }
  }, [])

  const openLibraryPane = useCallback(
    (pane: LibraryPane) => {
      setLibraryPane(pane)
      setLibraryPermissionAppId(null)
      navigateView('library', 'push', {
        librarySurface: 'manage',
        libraryPane: pane,
      })
    },
    [navigateView],
  )

  const openLibraryPermissionApp = useCallback(
    (appId: string) => {
      const id = appId.trim()
      if (!id) return
      setLibraryPane('permissions')
      setLibraryPermissionAppId(id)
      navigateView('library', 'push', {
        librarySurface: 'manage',
        libraryPane: 'permissions',
        libraryPermissionAppId: id,
      })
    },
    [navigateView],
  )

  const closeLibraryPermissionApp = useCallback(() => {
    const cur = readPocketHistoryState()
    if (cur?.view === 'library' && cur.libraryPermissionAppId) {
      history.back()
      return
    }
    setLibraryPermissionAppId(null)
    if (!applyingHistoryRef.current) {
      replacePocketView('library', {
        librarySurface: librarySurfaceRef.current,
        libraryPane: 'permissions',
      })
    }
  }, [])

  const closeLibraryPane = useCallback(() => {
    const cur = readPocketHistoryState()
    if (cur?.view === 'library' && (cur.libraryPane || cur.libraryPermissionAppId)) {
      history.back()
      return
    }
    setLibraryPane(null)
    setLibraryPermissionAppId(null)
    if (!applyingHistoryRef.current) {
      replacePocketView('library', {
        librarySurface: librarySurfaceRef.current,
      })
    }
  }, [])

  const popStudioChatThen = useCallback((next: () => void) => {
    afterStudioChatPopRef.current = next
    applyingHistoryRef.current = true
    history.back()
  }, [])

  const peelHistoryThen = useCallback((delta: number, next: () => void) => {
    if (delta <= 1) {
      popStudioChatThen(next)
      return
    }
    afterStudioChatPopRef.current = () => peelHistoryThen(delta - 1, next)
    applyingHistoryRef.current = true
    history.back()
  }, [popStudioChatThen])

  const goHome = () => {
    if (isFirstRunConnectPending()) completeFirstRunOwnPath()
    const leavingView = viewRef.current
    markOnboardingDone()
    const launcherKind = asHostLauncherKind(leavingView)
    const finishGoHome = () => {
      clearShellTab()
      setShellNavError('')
      setActiveId(null)
      setAppPresentation('workbench')
      const depth =
        leavingView === 'run' ? runStackDepthRef.current : 0
      const action = goHomeHistoryAction(depth)
      runStackDepthRef.current = 0
      if (action.kind === 'go') {
        applyingHistoryRef.current = true
        history.go(action.delta)
        setView('scene')
        queueMicrotask(() => {
          applyingHistoryRef.current = false
        })
      } else if (
        viewRef.current === 'studio' ||
        isStudioHistoryTop(readPocketHistoryState()?.view)
      ) {
        const leaveHome = resolveStudioLeaveToHomeAction({
          topView: readPocketHistoryState()?.view,
          canPeel: canHistoryPeel(),
        })
        reportShellDebug({
          phase: 'studio_leave',
          persist: false,
          data: {
            step: 'go-home',
            action: leaveHome.kind,
            delta: leaveHome.kind === 'pop-then-replace' ? leaveHome.delta : 0,
            ...captureBackTrace(),
          },
        })
        if (leaveHome.kind === 'pop-then-replace') {
          peelHistoryThen(leaveHome.delta, () => {
            if (!shouldReplaceHomeAfterStudioPeel(viewRef.current)) return
            navigateView('scene', 'replace')
          })
        } else {
          navigateView('scene', 'replace')
        }
      } else {
        navigateView('scene', 'replace')
      }
      persistLastSession({ view: 'scene' })
      const fromLauncher = isHostLauncherAppView(leavingView)
      if (fromLauncher) {
        // Mutations already refresh; skip empty App re-render + list_apps on leave.
        if (consumeHostCatalogDirty()) void refreshApps()
      } else {
        setHomeReload((n) => n + 1)
        void refreshApps()
      }
    }
    // Paint is-exiting first; defer setView/catalog so the leave motion is not
    // postponed by the home commit (user saw delay then a snap to end).
    if (launcherKind && primeHostLauncherExit(launcherKind)) {
      requestAnimationFrame(finishGoHome)
      return
    }
    finishGoHome()
  }

  useEffect(() => {
    if (view !== 'run' || activeId) return
    // Peer space-menu leaf on 运行席 has no light-app id — do not bounce home.
    if (getPeerSpaceSurface()) return
    runStackDepthRef.current = 0
    setAppPresentation('workbench')
    navigateView('scene', 'replace')
  }, [view, activeId, navigateView])

  useEffect(() => {
    if (view !== 'studio') return
    if (activeApp) return
    if (activeId) {
      void getApp(activeId).then((app) => {
        if (app) {
          setActiveApp(app)
          return
        }
        const miss = studioStoreMissRef?.current
        if (
          resolveStudioStoreMiss({
            view: 'studio',
            activeId,
            pendingCreateId: miss?.pendingCreateId ?? null,
            memoryApp: miss?.memoryAppFor(activeId) ?? null,
          }) === 'keep'
        ) {
          return
        }
        reportShellDebug({
          phase: 'studio_blank',
          message: 'studio missing app',
          appId: activeId,
        })
        setActiveId(null)
        navigateView('scene', 'replace')
      })
      return
    }
    reportShellDebug({
      phase: 'studio_blank',
      message: 'studio without activeId',
    })
    navigateView('scene', 'replace')
  }, [
    view,
    activeApp,
    activeId,
    navigateView,
    setActiveApp,
    setActiveId,
    studioStoreMissRef,
  ])

  useEffect(() => {
    const w = window as ZaogetBackWindow & { __sepzokGoHome?: () => void }
    const goHomeFromBack = () => {
      if (viewRef.current === 'scene') return
      navigateView('scene', 'replace')
    }
    const recordBack = (
      phase: 'back_handled' | 'back_unhandled',
      data: Record<string, unknown>,
      appId?: string,
    ) => {
      const persist = phase === 'back_unhandled' ? undefined : false
      reportShellDebug({
        phase,
        persist,
        appId,
        data,
      })
      rememberLastBack(data)
    }
    w.__sepzokGoHome = goHomeFromBack
    const uninstallDump = installBackDump()
    const unregisterInner = registerHostBackInner(() => {
      const seq = nextBackSeq()
      const before = captureBackTrace()
      if (dismissTopOverlay()) {
        recordBack('back_handled', {
          seq,
          via: 'overlayBack',
          dismissed: lastOverlayDismissed(),
          skipped: lastOverlaySkipped(),
          overlayAfter: overlayBackDepth(),
          overlaysAfter: overlayBackLabels(),
          ...before,
        })
        return true
      }
      const v = viewRef.current
      const depth = runStackDepthRef.current
      if (v === 'scene') {
        const homeBack = w.__sepzokHomeBack
        if (typeof homeBack === 'function' && homeBack()) {
          recordBack('back_handled', {
            seq,
            view: v,
            depth,
            via: 'homeBack',
            ...before,
          })
          return true
        }
        // Nav root while controlling a node / SV mobile: leave context
        // (same outcome as the retired info-bar「离开」). Do not finish.
        if (
          getSessionViewsMobileSnapshot().active &&
          leaveSessionViewsMobileHost(() => {
            clearPeerSpaceSurface()
            publishSvChatScope(null)
          })
        ) {
          navigateView('scene', 'replace')
          recordBack('back_handled', {
            seq,
            view: v,
            depth,
            via: 'leaveSessionViews',
            ...before,
          })
          return true
        }
        if (guardHostExitWithLiveStudio()) {
          recordBack('back_handled', {
            seq,
            view: v,
            depth,
            via: 'studioExitGuard',
            ...before,
          })
          return true
        }
        recordBack('back_unhandled', { seq, view: v, depth, ...before })
        return false
      }
      if (v === 'run') {
        if (isPlayerBuild()) {
          recordBack('back_unhandled', { seq, view: v, depth, ...before })
          return false
        }
        const via =
          depth >= 1 && canHistoryPeel() ? 'history.back' : 'replace-home'
        if (via === 'history.back') history.back()
        else navigateView('scene', 'replace')
        recordBack(
          'back_handled',
          { seq, view: v, depth, via, ...before },
          activeIdRef.current || undefined,
        )
        return true
      }
      if (v === 'settings') {
        const settingsBack = w.__sepzokSettingsBack
        if (typeof settingsBack === 'function' && settingsBack()) {
          requestAnimationFrame(() => {
            recordBack('back_handled', {
              seq,
              view: v,
              depth,
              via: 'settingsBack',
              overlay: overlayBackDepth(),
              ...before,
            })
          })
          return true
        }
        const via = leaveHostLauncherToHome(goHomeFromBack)
        recordBack('back_handled', { seq, view: v, depth, via, ...before })
        return true
      }
      if (v === 'studio') {
        const studioBack = w.__sepzokStudioBack
        if (typeof studioBack === 'function' && studioBack()) {
          recordBack('back_handled', {
            seq,
            view: v,
            depth,
            via: w.__sepzokLastBackVia || 'studioBack',
            ...before,
            after: captureBackTrace(),
          })
          return true
        }
        const via = backOrHome(goHomeFromBack)
        recordBack('back_handled', { seq, view: v, depth, via, ...before })
        return true
      }
      if (v === 'discover') {
        const discoverBack = w.__sepzokDiscoverBack
        if (typeof discoverBack === 'function' && discoverBack()) {
          recordBack('back_handled', {
            seq,
            view: v,
            depth,
            via: 'discoverBack',
            ...before,
          })
          return true
        }
        const via = leaveHostLauncherToHome(goHomeFromBack)
        recordBack('back_handled', { seq, view: v, depth, via, ...before })
        return true
      }
      if (readHostChatSheet()) {
        closeVoiceChat()
        recordBack('back_handled', {
          seq,
          view: v,
          depth,
          via: 'host-chat-sheet',
          ...before,
        })
        return true
      }
      if (v === 'chat') {
        closeVoiceChat()
        recordBack('back_handled', {
          seq,
          view: v,
          depth,
          via: canHistoryPeel() ? 'history.back' : 'replace-home',
          ...before,
        })
        return true
      }
      if (v === 'voxel') {
        const voxelBack = w.__sepzokVoxelBack
        if (typeof voxelBack === 'function' && voxelBack()) {
          recordBack('back_handled', {
            seq,
            view: v,
            depth,
            via: 'voxelBack',
            ...before,
          })
          return true
        }
        const via = backOrHome(goHomeFromBack)
        recordBack('back_handled', { seq, view: v, depth, via, ...before })
        return true
      }
      if (v === 'library') {
        if (libraryDetailAppIdRef.current) {
          closeLibraryDetail()
          recordBack('back_handled', {
            seq,
            view: v,
            depth,
            via: 'libraryDetailBack',
            ...before,
          })
          return true
        }
        if (libraryPermissionAppIdRef.current) {
          closeLibraryPermissionApp()
          recordBack('back_handled', {
            seq,
            view: v,
            depth,
            via: 'libraryPermissionBack',
            ...before,
          })
          return true
        }
        if (libraryPaneRef.current) {
          closeLibraryPane()
          recordBack('back_handled', {
            seq,
            view: v,
            depth,
            via: 'libraryPaneBack',
            ...before,
          })
          return true
        }
        const via = leaveHostLauncherToHome(goHomeFromBack)
        recordBack('back_handled', { seq, view: v, depth, via, ...before })
        return true
      }
      if (
        v === 'onboarding' ||
        v === 'ondevice-setup' ||
        v === 'invite' ||
        v === 'invite-handoff' ||
        isCastDisplayView(v)
      ) {
        const via = leaveHostLauncherToHome(goHomeFromBack)
        recordBack('back_handled', { seq, view: v, depth, via, ...before })
        return true
      }
      const via = leaveHostLauncherToHome(goHomeFromBack)
      recordBack('back_handled', { seq, view: v, depth, via, ...before })
      return true
    })
    return () => {
      unregisterInner()
      uninstallDump()
      delete w.__sepzokGoHome
    }
  }, [closeVoiceChat, navigateView])

  useEffect(() => {
    markLastSessionBootStable()
  }, [])

  useEffect(() => {
    const persistNow = () => {
      persistLiveSession({
        view: viewRef.current,
        presentation: appPresentationRef.current,
        appId: activeIdRef.current,
        libraryDetailAppId: libraryDetailAppIdRef.current,
        immediate: true,
      })
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') persistNow()
    }
    window.addEventListener('pagehide', persistNow)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', persistNow)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])

  return {
    view,
    setView,
    viewRef,
    applyingHistoryRef,
    runStackDepthRef,
    appPresentation,
    setAppPresentation,
    appPresentationRef,
    libraryDetailAppId,
    libraryDetailAppIdRef,
    setLibraryDetailAppId,
    librarySurface,
    librarySurfaceRef,
    libraryPane,
    libraryPaneRef,
    libraryPermissionAppId,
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
  }
}
