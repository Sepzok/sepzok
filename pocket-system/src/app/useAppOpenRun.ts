import { useEffect, useRef } from 'react'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { getApp, listApps, putApp } from '../lib/db'
import { getScopeCacheByAppId, isScopeCacheAppId, pocketAppFromScopeCache } from '../lib/mineBridge.ts'
import {
  isTrialApp,
  purgeExpiredTrials,
  renewTrialApp,
} from '../lib/officialTemplates/trial.ts'
import { normalizePreferredOrientation } from '../lib/exportImport'
import { isDrawDocApp } from '../lib/draw/identity.ts'
import { pluginRouteEnabled } from '../lib/capability/pluginRoutes.assembled.ts'
import { isVoxelWorldApp } from '../lib/voxel/identity.ts'
import { shouldOpenEmptyStarterInStudio } from '../lib/studio/openEmptyStarter.ts'
import { isHomeApp } from '../lib/homes'
import {
  consumePendingQuickAction,
  peekPendingQuickAction,
  setPendingQuickAction,
} from '../lib/quickActions.ts'
import { clearLastSession } from '../lib/lastSession'
import { resolveStudioStoreMiss } from '../lib/lazyCreate'
import { recordAppOpenInCatalog } from '../lib/libraryOrg'
import { listRecentAppIds, removeRecentAppId } from '../lib/recentApps'
import { markOnboardingDone, setLastAppId } from '../lib/settings'
import {
  canHistoryPeel,
  landscapeRunHistoryModes,
  openAppFromPort,
  readPocketHistoryState,
  resolveStudioLeaveBackPaint,
  resolveStudioLeaveToBackAction,
  resolveStudioLeaveToRunAction,
} from '../lib/navHistory'
import { reportShellDebug } from '../lib/diagnostics/shellDebug'
import { setPortRouterOpenApp } from '../lib/scene/router'
import { setLightAppOpenApp } from '../lib/capability/lightAppInvoke.ts'
import { bindCallAlertHost } from '../lib/alerts'
import { requestCallAlertPresent } from '../components/CallAlertHost'
import { bindScreenshotChipRoute, resolveScreenshotChipRoute } from '../lib/diagnostics/screenshotFeedback'
import { getActiveHomeAppId } from '../lib/settings'
import { addHostCustomEventListener } from '../lib/bridgeChannel.ts'
import { deliverNativeAlert } from '../lib/alerts'
import { ensurePlayerBundledApp } from '../lib/player/boot.ts'
import { requestTrialOpenConfirm } from '../components/TrialConfirmHost'
import type { AppView, PocketApp } from '../types'
import type { AppPresentation } from '../lib/appSurface'
import type { useT } from '../lib/i18n/react'

type Translate = ReturnType<typeof useT>

export function useAppOpenRun(opts: {
  t: Translate
  playerBuild: boolean
  view: AppView
  pendingCreateId: string | null
  navigateView: (
    next: AppView,
    mode?: 'push' | 'replace',
    extras?: Record<string, unknown>,
  ) => void
  viewRef: MutableRefObject<AppView>
  activeId: string | null
  activeIdRef: MutableRefObject<string | null>
  setActiveId: Dispatch<SetStateAction<string | null>>
  setActiveApp: Dispatch<SetStateAction<PocketApp | null>>
  setApps: Dispatch<SetStateAction<PocketApp[]>>
  activeAppRef: MutableRefObject<PocketApp | null>
  setAppPresentation: Dispatch<SetStateAction<AppPresentation>>
  setShellNavError: Dispatch<SetStateAction<string>>
  setShellNavToast: Dispatch<SetStateAction<string>>
  setDrawLaunchAppId: Dispatch<SetStateAction<string | null>>
  setVoxelLaunchAppId: Dispatch<SetStateAction<string | null>>
  clearShellTab: () => void
  attachPrimarySlot: (app: PocketApp, slotRef?: string) => void
  goHome: () => void
  popStudioChatThen: (fn: () => void) => void
  applyingHistoryRef: MutableRefObject<boolean>
  runStackDepthRef: MutableRefObject<number>
  studioStoreMissRef: MutableRefObject<{
    pendingCreateId: string | null
    memoryAppFor: (id: string) => PocketApp | null
  }>
  studioOpenedFromRunRef: MutableRefObject<boolean>
  studioLeaveRevealRef: MutableRefObject<import('../lib/navHistory').StudioLeaveRevealHost | null>
  skipNextTrialConfirmRef: MutableRefObject<boolean>
  openStudio: (
    app: PocketApp,
    opts?: {
      intent?: 'edit'
      openChat?: boolean
      seedDraft?: string
      autoSubmit?: boolean
    },
  ) => void
  playerReady: boolean
  setPlayerReady: Dispatch<SetStateAction<boolean>>
  setRecentAppIds: Dispatch<SetStateAction<string[]>>
}) {
  const {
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
  } = opts


  useEffect(() => {
    if (!playerBuild) return
    let cancelled = false
    void ensurePlayerBundledApp()
      .then((app) => {
        if (cancelled) return
        setActiveId(app.id)
        setActiveApp(app)
        setPlayerReady(true)
      })
      .catch(() => {
        if (!cancelled) setPlayerReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [playerBuild])

  useEffect(() => {
    if (!playerReady) return
    if (!activeId || (view !== 'studio' && view !== 'run')) {
      if (view !== 'studio') setActiveApp(null)
      return
    }
    if (pendingCreateId === activeId) return
    void getApp(activeId).then((app) => {
      if (activeIdRef.current !== activeId) return
      let resolved = app
      if (!resolved && isScopeCacheAppId(activeId)) {
        const cached = getScopeCacheByAppId(activeId)
        if (cached) resolved = pocketAppFromScopeCache(cached)
      }
      if (resolved) {
        setActiveApp(resolved)
        attachPrimarySlot(resolved)
        return
      }
      const miss = studioStoreMissRef.current
      if (
        resolveStudioStoreMiss({
          view: viewRef.current,
          activeId,
          pendingCreateId: miss.pendingCreateId,
          memoryApp: miss.memoryAppFor(activeId) ?? activeAppRef.current,
        }) === 'keep'
      ) {
        return
      }
      clearLastSession()
      setActiveId(null)
      if (viewRef.current === 'run' || viewRef.current === 'studio') {
        navigateView('scene', 'replace')
      }
    })
  }, [activeId, view, pendingCreateId, navigateView, attachPrimarySlot, playerReady])

  const openRun = (
    id: string,
    opts?: {
      historyMode?: 'push' | 'replace'
      actionId?: string
      actionArguments?: Record<string, unknown>
    },
  ) => {
    markOnboardingDone()
    const historyMode = opts?.historyMode ?? 'push'
    void (async () => {
      try {
        await purgeExpiredTrials()
        let app = await getApp(id)
        if (!app && isScopeCacheAppId(id)) {
          const cached = getScopeCacheByAppId(id)
          if (cached) app = pocketAppFromScopeCache(cached)
        }
        if (!app) {
          const listed = (await listApps()).find(
            (row) => row.id === id || row.presetId === id,
          )
          if (listed) app = (await getApp(listed.id)) ?? listed
        }
        if (!app) {
          consumePendingQuickAction(id)
          removeRecentAppId(id)
          setRecentAppIds(listRecentAppIds())
          setShellNavError(t('library.trial.gone'))
          clearShellTab()
          return
        }
        // A stale Home open must not cover a Studio session that started during getApp.
        if (viewRef.current === 'studio' && activeIdRef.current && activeIdRef.current !== id) {
          consumePendingQuickAction(id)
          return
        }
        if (isDrawDocApp(app) && !pluginRouteEnabled('draw')) {
          consumePendingQuickAction(id)
          setShellNavError(t('library.draw.unavailable'))
          return
        }
        if (isDrawDocApp(app)) {
          consumePendingQuickAction(id)
          setDrawLaunchAppId(app.id)
          setLastAppId(id)
          if (!isHomeApp(app)) {
            try {
              await recordAppOpenInCatalog(setApps, app)
            } catch {
              /* usage accounting must not block open */
            }
          }
          navigateView('draw', historyMode, { appId: id })
          return
        }
        if (isVoxelWorldApp(app) && !pluginRouteEnabled('voxel')) {
          consumePendingQuickAction(id)
          setShellNavError(t('library.voxel.unavailable'))
          return
        }
        if (isVoxelWorldApp(app)) {
          consumePendingQuickAction(id)
          setVoxelLaunchAppId(app.id)
          setLastAppId(id)
          if (!isHomeApp(app)) {
            try {
              await recordAppOpenInCatalog(setApps, app)
            } catch {
              /* usage accounting must not block open */
            }
          }
          navigateView('voxel', historyMode, { appId: id })
          return
        }
        if (shouldOpenEmptyStarterInStudio(app)) {
          consumePendingQuickAction(id)
          setShellNavToast(t('chrome.inUse.emptyStarterOpen'))
          openStudio(app, { intent: 'edit', openChat: true })
          return
        }
        if (isTrialApp(app)) {
          const skipConfirm = skipNextTrialConfirmRef.current
          skipNextTrialConfirmRef.current = false
          if (!skipConfirm && !(await requestTrialOpenConfirm(app))) {
            consumePendingQuickAction(id)
            return
          }
          app = renewTrialApp(app)
          await putApp(app)
        }
        if (opts?.actionId) {
          setPendingQuickAction(
            id,
            opts.actionArguments
              ? { id: opts.actionId, arguments: opts.actionArguments }
              : opts.actionId,
          )
        } else if (!peekPendingQuickAction(id)) {
          consumePendingQuickAction(id)
        }
        setLastAppId(id)
        setActiveId(id)
        setActiveApp(app)
        attachPrimarySlot(app)
        if (!isHomeApp(app)) {
          try {
            // Disk before navigate so goHome → refreshApps cannot reintroduce openCount 0.
            await recordAppOpenInCatalog(setApps, app)
          } catch {
            /* usage accounting must not block open */
          }
        }
        const landscape =
          normalizePreferredOrientation(app.preferredOrientation) ===
          'landscape'
        const runExtras = (presentation: 'workbench' | 'standalone') => ({
          presentation,
          appId: id,
        })
        if (landscape) {
          // Always sync workbench underlayer appId, then push standalone.
          // Skipping underlayer when already on workbench left a stale appId.
          // Leaving Studio must replace the studio entry, not push under it.
          const modes =
            historyMode === 'replace'
              ? { underlayer: 'replace' as const, standalone: 'push' as const }
              : landscapeRunHistoryModes(viewRef.current === 'run')
          setAppPresentation('workbench')
          navigateView('run', modes.underlayer, runExtras('workbench'))
          setAppPresentation('standalone')
          navigateView('run', modes.standalone, runExtras('standalone'))
          reportShellDebug({
            phase: 'landscape_open',
            appId: id,
            data: {
              underlayer: modes.underlayer,
              depthAfter: runStackDepthRef.current,
            },
          })
        } else {
          setAppPresentation('workbench')
          navigateView('run', historyMode, runExtras('workbench'))
          reportShellDebug({
            phase: 'open_run',
            appId: id,
            data: { presentation: 'workbench', historyMode },
          })
        }
      } catch (err) {
        console.error('[sepzok] openRun failed', id, err)
      }
    })()
  }

  const leaveStudioToBack = () => {
    const action = resolveStudioLeaveToBackAction({
      topView: readPocketHistoryState()?.view,
      canPeel: canHistoryPeel(),
    })
    const reveal = studioLeaveRevealRef.current
    studioLeaveRevealRef.current = null
    const paint = resolveStudioLeaveBackPaint({ action, reveal })
    reportShellDebug({
      phase: 'studio_leave',
      persist: false,
      data: {
        step: 'to-back',
        action: action.kind,
        paint: paint.kind,
        delta: action.kind === 'pop' ? action.delta : 0,
        topView: readPocketHistoryState()?.view ?? null,
        canPeel: canHistoryPeel(),
      },
    })
    studioOpenedFromRunRef.current = false
    if (paint.kind === 'home') {
      goHome()
      return
    }
    // Paint host sync, then peel History. Skipping the wait on popstate before
    // setView is what catalog-scale studio→chats needs; stack still peels via go.
    if (paint.kind === 'replace') {
      // Paint host via setView without rewriting History, then peel studio.
      // (sync DOM flush / replace-top+rAF-go both desynced dock for catalog probes.)
      applyingHistoryRef.current = true
      try {
        if (paint.reveal.view === 'library') {
          const extras = {
            librarySurface: paint.reveal.librarySurface,
            ...(paint.reveal.libraryDetailAppId
              ? { libraryDetailAppId: paint.reveal.libraryDetailAppId }
              : {}),
            ...(paint.reveal.libraryPane
              ? { libraryPane: paint.reveal.libraryPane }
              : {}),
          }
          navigateView('library', 'replace', extras)
        } else {
          navigateView('scene', 'replace')
        }
      } finally {
        applyingHistoryRef.current = false
      }
      history.go(-1)
      return
    }
    history.go(-paint.delta)
  }

  const leaveStudioToRun = (id: string, openedFromRun?: boolean) => {
    const fromRun =
      openedFromRun ?? studioOpenedFromRunRef.current
    const action = resolveStudioLeaveToRunAction({
      topView: readPocketHistoryState()?.view,
      openedFromRun: fromRun,
      canPeel: canHistoryPeel(),
    })
    reportShellDebug({
      phase: 'studio_leave',
      persist: false,
      appId: id,
      data: {
        step: 'to-run',
        action: action.kind,
        delta:
          action.kind === 'pop'
            ? action.delta
            : action.kind === 'pop-then-replace'
              ? 1
              : 0,
        fromRun,
        topView: readPocketHistoryState()?.view ?? null,
        canPeel: canHistoryPeel(),
      },
    })
    studioOpenedFromRunRef.current = false
    if (action.kind === 'pop') {
      history.go(-action.delta)
      return
    }
    if (action.kind === 'pop-then-replace') {
      popStudioChatThen(() => openRun(id, { historyMode: 'replace' }))
      return
    }
    openRun(id, { historyMode: 'replace' })
  }

  /** Trial path after OfficialAppsPanel already confirmed (skip second dialog). */
  const openConfirmedTrial = (id: string) => {
    skipNextTrialConfirmRef.current = true
    openRun(id)
  }

  const openStandalone = (id: string) => {
    markOnboardingDone()
    setLastAppId(id)
    setActiveId(id)
    void (async () => {
      let app = await getApp(id)
      if (!app && isScopeCacheAppId(id)) {
        const cached = getScopeCacheByAppId(id)
        if (cached) app = pocketAppFromScopeCache(cached)
      }
      if (!app) return
      setActiveApp(app)
      attachPrimarySlot(app)
      const runExtras = (presentation: 'workbench' | 'standalone') => ({
        presentation,
        appId: id,
      })
      const landscape =
        normalizePreferredOrientation(app.preferredOrientation) === 'landscape'
      const modes = landscapeRunHistoryModes(viewRef.current === 'run')
      setAppPresentation('workbench')
      navigateView('run', modes.underlayer, runExtras('workbench'))
      setAppPresentation('standalone')
      navigateView('run', modes.standalone, runExtras('standalone'))
      reportShellDebug({
        phase: landscape ? 'landscape_reenter' : 'open_standalone',
        appId: id,
        data: {
          underlayer: modes.underlayer,
          preferredOrientation: app.preferredOrientation ?? 'any',
        },
      })
    })()
  }

  const openRunRef = useRef(openRun)
  openRunRef.current = openRun
  const navigateViewRef = useRef(navigateView)
  navigateViewRef.current = navigateView

  useEffect(() => {
    // Port "View" while already on a run: replace so history.appId updates to
    // the callee before await getApp (IDB can be slow under create).
    const openFromPort = (appId: string) => {
      openAppFromPort(appId, {
        currentView: viewRef.current,
        setLastAppId,
        setActiveId,
        setAppPresentation,
        navigateView,
        openRun: (id, opts) => openRunRef.current(id, opts),
      })
    }
    setPortRouterOpenApp(openFromPort)
    // Keep light-app openApp as plain openRun — sync navigate here remounted
    // the caller mid-invoke under create-flow suite load.
    setLightAppOpenApp((appId) => {
      openRunRef.current(appId)
    })
    return () => {
      setPortRouterOpenApp(null)
      setLightAppOpenApp(null)
    }
  }, [])

  useEffect(() => {
    return bindCallAlertHost(requestCallAlertPresent, (id) => {
      openRunRef.current(id)
    })
  }, [])

  useEffect(() => {
    const onNative = (ev: Event) => {
      const detail = (ev as CustomEvent<Record<string, unknown>>).detail
      if (!detail || typeof detail !== 'object') return
      const appId = typeof detail.appId === 'string' ? detail.appId : ''
      const title = typeof detail.title === 'string' ? detail.title : ''
      if (!appId || !title) return
      void deliverNativeAlert({
        id: typeof detail.id === 'string' ? detail.id : undefined,
        appId,
        title,
        body: typeof detail.body === 'string' ? detail.body : undefined,
        tag: typeof detail.tag === 'string' ? detail.tag : undefined,
        vibrate: typeof detail.vibrate === 'boolean' ? detail.vibrate : undefined,
        sound: typeof detail.sound === 'boolean' ? detail.sound : undefined,
      })
    }
    return addHostCustomEventListener('sepzok-alert-native', onNative)
  }, [])

  useEffect(() => {
    return bindScreenshotChipRoute(() =>
      resolveScreenshotChipRoute({
        view,
        runOrStudioAppId: activeId,
        homeAppId: getActiveHomeAppId(),
      }),
    )
  }, [view, activeId])

  return {
    openRun,
    leaveStudioToBack,
    leaveStudioToRun,
    openConfirmedTrial,
    openStandalone,
    navigateViewRef,
  }
}
