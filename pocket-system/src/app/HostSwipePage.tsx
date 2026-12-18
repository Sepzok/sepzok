import { offersOfficialLogin } from '../lib/firstRun/aiGuidance.ts'
import { requestHostConfirm } from '../lib/hostDialog.ts'
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  MineClaimHostBridge,
  MineJoinConfirmModal,
  PairOfferHostBridge,
  PeerSpaceSurfaceView,
  type MineJoinConfirmTarget,
} from '../lib/hostNodeSurfaces.ts'
import { clearPeerSpaceSurface, getPeerSpaceSurface, subscribePeerSpaceSurface } from '../lib/mineBridge.ts'
import { useHostChromeReady } from '../hooks/useHostChromeReady.ts'
import { useHostPagePerfMount } from '../hooks/useHostPagePerfMount.ts'
import { markHostPagePerf } from '../lib/diagnostics/hostPagePerf.ts'
import { subscribeHostPlugins } from '../lib/capability/context.ts'
import { useModulesSettingsEntryAvailable } from '../hooks/useModulesSettingsEntry.ts'
import { subscribeHostHomeMode } from '../lib/hostHome.ts'
import { DiscoverView } from '../views/DiscoverView'
import { LibraryView } from '../views/LibraryView'
import { RunView } from '../views/RunView'
import { SettingsView } from '../views/SettingsView'
import { ChatLauncherPage } from '../views/ChatLauncherPage.tsx'
import { HostToast } from '../components/HostToast'
import { InUseHomeView } from '../views/InUseHomeView'
import { hasCreateWriter } from '../lib/cloud/preferOfficialCloud.ts'
import { getCloudSessionToken } from '../lib/cloud/prefs.ts'
import {
  completeFirstRunOwnPath,
  hasSavedOwnAiKey,
  isFirstRunConnectPending,
  readDefaultOnDeviceStackReady,
} from '../lib/firstRun/connect.ts'
import { hasLocalAppStudioModel } from '../lib/studio/createOffline.ts'
import { parkedReplayApp } from '../lib/studio/parkedOverlayReplay.ts'
import { markHostCatalogDirty } from '../lib/hostCatalogDirty.ts'
import { noteParkedHostRender } from '../lib/hostParkedRender.ts'
import { isHomeApp } from '../lib/homes'
import {
  filterVisibleLauncherApps,
  isArchived,
  shouldHideFromLauncher,
} from '../lib/libraryOrg'
import { isOfficialBuiltinShelfEnabled } from '../lib/officialTemplates/channelTemplates.ts'
import { isTrialApp } from '../lib/officialTemplates/trial.ts'
import { subscribeHostModulePreview } from '../lib/distribution/hostModulePreview.ts'
import { isPlayerBuild } from '../lib/player/mode.ts'
import {
  navigateToCastDisplay,
  setDisplayCastIntent,
  useCastDisplayMenuOn,
} from '../lib/castBridge.ts'
import {
  homeHostScanAvailable,
  resolveHostScanAction,
  setPendingScan,
} from '../lib/hostScan.ts'
import { setNearbyReceiveIntent } from '../lib/transferBridge.ts'
import { hostScanQr } from '../lib/runtime/hostQrScan.ts'
import { HostedPairOfferHostBridge } from '../components/HostedPairOfferHostBridge.tsx'
import { startMineClaimRequest } from '../lib/mineBridge.ts'
import { connectScannedPeer } from '../lib/mineBridge.ts'
import { useT } from '../lib/i18n/react'
import { isDesktopGridEnabled } from '../desktop/desktopSlots.ts'
import {
  hostSwipePagePropsEqual,
  type HostSwipePageProps,
} from './hostSwipePageEqual.ts'
import {
  enterHomeManage,
  exitHomeManage,
} from '../lib/library/homeManage.ts'
import { openHomeCustomizeConversation } from '../lib/homeCustomize/open.ts'
import {
  clearHostAssistantActions,
  registerHostAssistantActions,
} from '../lib/hostAssistant/actions.ts'
import {
  readHostChatSheet,
  subscribeHostChatSheet,
} from '../lib/mobile/hostChatSheet.ts'

export type { HostSwipePageProps }
export { hostSwipePagePropsEqual }

export const HostSwipePage = memo(function HostSwipePage({
  props,
  view,
  appId,
  active = true,
}: HostSwipePageProps) {
  useLayoutEffect(() => {
    if (!active) noteParkedHostRender(view)
  })
  const [, setHomeTick] = useState(0)
  const hostChromeReady = useHostChromeReady()
  const modulesSettingsEntry = useModulesSettingsEntryAvailable()
  const pageAppId = appId !== undefined ? appId : props.activeId
  useHostPagePerfMount({
    view,
    role: active ? 'center' : 'peek',
    appId: pageAppId,
  })
  useEffect(() => {
    if (!active) return
    if (view !== 'scene' && view !== 'home') return
    markHostPagePerf(hostChromeReady ? 'chrome_ready' : 'chrome_wait', {
      view,
    })
  }, [active, view, hostChromeReady])
  useEffect(() => {
    if (!active) return
    return subscribeHostPlugins(() => setHomeTick((n) => n + 1))
  }, [active])
  useEffect(() => {
    if (!active) return
    return subscribeHostHomeMode(() => setHomeTick((n) => n + 1))
  }, [active])
  useEffect(() => {
    if (!active) return
    return subscribeHostModulePreview(() => setHomeTick((n) => n + 1))
  }, [active])
  useEffect(() => {
    if (active && (view === 'home' || view === 'scene')) return
    exitHomeManage()
  }, [active, view])
  const peerSpaceSurface = useSyncExternalStore(
    subscribePeerSpaceSurface,
    getPeerSpaceSurface,
    getPeerSpaceSurface,
  )
  const {
    navigateView,
    settings,
    goHome,
    apps,
    recentAppsForBar,
    pendingCreateId,
    pendingDraftApp,
    openRun,
    openStudio,
    appPresentation,
    runReloadToken,
    openStandalone,
    refreshApps,
    openConfirmedTrial,
    clearShellTab,
    setHomeReload,
    libraryDetailAppId,
    librarySurface,
    libraryPane,
    libraryPermissionAppId,
    openLibraryDetail,
    closeLibraryDetail,
    openLibraryPane,
    openLibraryPermissionApp,
    closeLibraryPermissionApp,
    closeLibraryPane,
    bootMessage,
    bootError,
    setBootMessage,
    setBootError,
    setSettings,
    setSettingsImmersed,
    beginNewAppStudio,
    openVoiceChat,
  } = props
  const hostChatSheetOpen = useSyncExternalStore(
    subscribeHostChatSheet,
    readHostChatSheet,
    () => false,
  )
  const openStudioRef = useRef(openStudio)
  openStudioRef.current = openStudio
  useEffect(() => {
    // Home chat is a sheet over home/scene — not view === 'chat'.
    if (!active || (view !== 'chat' && !hostChatSheetOpen)) return
    registerHostAssistantActions({
      openApp: (appId) => {
        openRun(appId)
      },
      editApp: (appId, seedDraft) => {
        const app = apps.find((a) => a.id === appId)
        if (!app) throw new Error(`editApp: app ${appId} not in host list`)
        const draft = seedDraft?.trim()
        openStudioRef.current(app, {
          intent: 'edit',
          openChat: true,
          ...(draft ? { seedDraft: draft } : {}),
        })
      },
      organizeApps: (ask) => {
        openHomeCustomizeConversation({ ask })
      },
      navigate: (target) => {
        if (target.kind === 'home') {
          clearShellTab()
          goHome()
          return
        }
        if (target.kind === 'manageApps') {
          enterHomeManage()
          return
        }
        if (target.kind === 'discover') {
          clearShellTab()
          navigateView('discover', 'push')
          return
        }
        if (target.kind === 'settings') {
          clearShellTab()
          navigateView('settings', 'push', {
            settingsPage: target.settingsPage ?? 'root',
          })
          return
        }
        if (target.kind === 'create') {
          beginNewAppStudio({
            fromHomeChat: target.fromHomeChat ?? true,
            seedDraft: target.seedDraft,
            ideaHandoff: target.ideaHandoff === true,
          })
        }
      },
      listApps: () =>
        filterVisibleLauncherApps(apps).map((a) => ({
          id: a.id,
          name: a.name,
          description: (a.description || '').slice(0, 200),
        })),
      proposeAppMutations: (plan) => {
        openHomeCustomizeConversation({ plan })
      },
    })
    return () => clearHostAssistantActions()
  }, [
    active,
    view,
    hostChatSheetOpen,
    apps,
    beginNewAppStudio,
    clearShellTab,
    goHome,
    navigateView,
    openRun,
  ])
  useEffect(() => {
    if (!import.meta.env.DEV) return
    if (typeof document === 'undefined') return
    if (document.documentElement.dataset.pocketE2e !== '1') return
    const w = window as Window & { __sepzokE2eOpenDisplayCast?: () => void }
    w.__sepzokE2eOpenDisplayCast = () => {
      setDisplayCastIntent({})
      navigateToCastDisplay(navigateView, 'push')
    }
    return () => {
      if (w.__sepzokE2eOpenDisplayCast) delete w.__sepzokE2eOpenDisplayCast
    }
  }, [navigateView])
  const [remixError, setRemixError] = useState('')
  const remixInFlightRef = useRef(false)
  const t = useT()
  const startRemix = useCallback(
    (prompt: string, opts?: { name?: string; replayId?: string }) => {
      // One 做同款 creates one app. The replay install is async, so a second tap
      // would pass the gate and create a second app before the first one lands.
      if (remixInFlightRef.current) return
      remixInFlightRef.current = true
      void (async () => {
        try {
          let productRemixFixture: Awaited<
            ReturnType<
              typeof import('../lib/studio/createReplay.ts')['loadPromoReplayFixture']
            >
          > | undefined
          if (opts?.replayId) {
            const replay = await import('../lib/studio/createReplay.ts')
            productRemixFixture = await replay.loadPromoReplayFixture(opts.replayId)
          }
          beginNewAppStudio({
            seedDraft: prompt,
            autoSubmit: true,
            name: opts?.name,
            productRemixReplayId: opts?.replayId,
            productRemixFixture,
          })
        } catch (err) {
          const { uninstallCreateReplay } = await import('../lib/studio/createReplay.ts')
          uninstallCreateReplay()
          setRemixError(err instanceof Error ? err.message : t('chrome.remix.missing'))
        } finally {
          remixInFlightRef.current = false
        }
      })()
    },
    [beginNewAppStudio, t],
  )

  const aiReady = hasCreateWriter({
    hasSession: Boolean(getCloudSessionToken()),
    hasOwnKey: hasSavedOwnAiKey(settings),
    onDeviceReady:
      readDefaultOnDeviceStackReady() || hasLocalAppStudioModel(),
  })
  const [mineDeviceJoin, setMineDeviceJoin] =
    useState<MineJoinConfirmTarget | null>(null)
  const [mineDeviceJoinBusy, setMineDeviceJoinBusy] = useState(false)

  const castMenuOn = useCastDisplayMenuOn()
  const castAppToDisplay = useCallback(
    (app: { id: string }) => {
      setDisplayCastIntent({ seedAppId: app.id })
      navigateToCastDisplay(navigateView, 'push')
    },
    [navigateView],
  )
  const handleHostScan = useCallback(async () => {
    const result = await hostScanQr()
    if (result.cancelled || !result.rawValue) return
    const action = resolveHostScanAction(result.rawValue, apps)
    if (action.kind === 'unknown') {
      throw new Error(t('chrome.home.scanUnknown'))
    }
    if (action.kind === 'display') {
      setDisplayCastIntent({ path: 'cloud', code: action.code })
      navigateToCastDisplay(navigateView, 'push')
      return
    }
    if (action.kind === 'transfer') {
      setNearbyReceiveIntent(action.joinText)
      clearShellTab()
      navigateView('discover', 'push', { discoverPane: 'nearby' })
      return
    }
    if (action.kind === 'mineDevice') {
      if (!String(action.draft.origin || '').trim()) {
        throw new Error(t('chrome.home.scanNeedOrigin'))
      }
      goHome()
      // Same scan flow as the Linked panel: probe, same-network notice, or pair request.
      const out = await connectScannedPeer({
        ...action.draft,
        origin: String(action.draft.origin),
      })
      if (out.kind === 'paired') {
        setMineDeviceJoin({
          deviceId: action.draft.deviceId,
          suggestedName: action.draft.suggestedName,
          origin: action.draft.origin,
          anonymousId: action.draft.anonymousId,
        })
      } else if (out.kind === 'pairRequested') {
        setBootMessage(t('library.runStore.waitingAllow'))
      }
      return
    }
    if (action.kind === 'openApp') {
      setPendingScan(action.appId, {
        rawValue: action.rawValue,
        kind: action.scanKind,
      })
      openRun(action.appId)
      return
    }
    throw new Error(t('chrome.home.scanUnknown'))
  }, [apps, clearShellTab, goHome, navigateView, openRun, setBootMessage, t])

  const catalogApps = useMemo(
    () => apps.filter((a) => !isHomeApp(a) && !isTrialApp(a)),
    [apps],
  )

  const homeLauncherApps = useMemo(() => {
    const recent = recentAppsForBar
      .map((row) => apps.find((a) => a.id === row.id))
      .filter((a): a is (typeof apps)[number] => Boolean(a))
      .filter((a) => !shouldHideFromLauncher(a))
    const seen = new Set(recent.map((a) => a.id))
    const rest = apps.filter(
      (a) =>
        !seen.has(a.id) &&
        !isHomeApp(a) &&
        !isArchived(a) &&
        !isTrialApp(a) &&
        !shouldHideFromLauncher(a),
    )
    return [...recent, ...rest]
  }, [apps, recentAppsForBar])

  const homeDraft = useMemo(
    () =>
      pendingCreateId && pendingDraftApp
        ? {
            id: pendingDraftApp.id,
            name: pendingDraftApp.name,
            icon: pendingDraftApp.icon,
          }
        : null,
    [pendingCreateId, pendingDraftApp],
  )

  const mineSheet = (
    <>
      <MineClaimHostBridge
        onMessage={setBootMessage}
        onError={setBootError}
      />
      <PairOfferHostBridge
        onMessage={setBootMessage}
        onError={setBootError}
      />
      <HostedPairOfferHostBridge
        onMessage={setBootMessage}
        onError={setBootError}
      />
      {mineDeviceJoin ? (
        <MineJoinConfirmModal
          target={mineDeviceJoin}
          busy={mineDeviceJoinBusy}
          onCancel={() => setMineDeviceJoin(null)}
          onConfirm={(name) => {
            setMineDeviceJoinBusy(true)
            void (async () => {
            try {
              await startMineClaimRequest({
                deviceId: mineDeviceJoin.deviceId,
                name,
                origin: mineDeviceJoin.origin,
                anonymousId: mineDeviceJoin.anonymousId,
              })
              setMineDeviceJoin(null)
              setBootMessage(t('chrome.home.mineClaimWaiting'))
            } catch (err) {
              const code = err instanceof Error ? err.message : String(err)
              if (code === 'mine_claim_need_login') {
                if (!offersOfficialLogin()) {
                  setBootError(t('chrome.home.mineClaimUnavailable'))
                  return
                }
                if (await requestHostConfirm({
                  title: t('studio.login.title'),
                  body: t('chrome.home.mineClaimNeedLogin'),
                  confirmLabel: t('chrome.channelGuide.loginAction'),
                })) {
                  setMineDeviceJoin(null)
                  navigateView('settings', 'push', { settingsPage: 'online-account' })
                }
                return
              }
              const msg =
                code === 'mine_claim_need_pair'
                  ? t('chrome.home.mineClaimNeedPair')
                  : code === 'mine_claim_not_owner'
                      ? t('chrome.home.mineClaimNotOwner')
                  : err instanceof Error
                    ? err.message
                    : String(err)
              setBootError(msg)
            } finally {
              setMineDeviceJoinBusy(false)
            }
            })()
          }}
        />
      ) : null}
    </>
  )

  const desktopGrid = isDesktopGridEnabled()
  /** Desktop compositor owns run iframes; home is the Dock phone-popup launcher. */
  const desktopOwnsRun = desktopGrid && view === 'run'
  /** Keep InUseHome mounted on desktop home/run so Dock Home remounts the same tree. */
  const desktopHomeInCompositor =
    desktopGrid &&
    (view === 'home' || view === 'scene' || view === 'run')

  const homePage = (
    <InUseHomeView
      apps={homeLauncherApps}
      organizeApps={catalogApps}
      draft={homeDraft}
      hasKey={aiReady}
      onRefresh={refreshApps}
      onOpenApp={(id, actionId) => openRun(id, { actionId })}
      onOpenDraft={() => {
        if (pendingDraftApp) {
          openStudio(pendingDraftApp, { intent: 'draft', openChat: true })
        }
      }}
      onCreate={() => {
        beginNewAppStudio()
      }}
      onRemix={startRemix}
      onDiscover={() => {
        clearShellTab()
        navigateView('discover', 'push', { discoverPane: 'menu' })
      }}
      onEnterHomeManage={() => enterHomeManage()}
      onEditApp={(app) => openStudio(app, { intent: 'edit', openChat: true })}
      onReturnParked={(appId) => {
        const app = apps.find((row) => row.id === appId) ?? parkedReplayApp(appId)
        if (!app) return
        openStudio(app, { openChat: true })
      }}
      onHostScan={homeHostScanAvailable() ? handleHostScan : undefined}
      onOpenChat={openVoiceChat}
      onGoSettings={(settingsPage) => {
        clearShellTab()
        navigateView('settings', 'push', { settingsPage })
      }}
      onOpenLibraryPane={openLibraryPane}
      onOpenLibraryPermissionApp={openLibraryPermissionApp}
      onCastToDisplay={castMenuOn ? castAppToDisplay : undefined}
      paneActive={active && (view === 'home' || view === 'scene')}
    />
  )

  let page: ReactNode = null
  if (view === 'scene' || view === 'home') {
    page = homePage
  } else if (view === 'run' && desktopHomeInCompositor) {
    // Keep home mounted (parked) so Dock Home returns to the same InUseHome;
    // run phones mount in DesktopRunPool.
    page = homePage
  } else if (view === 'run' && peerSpaceSurface && !desktopOwnsRun) {
    page = (
      <PeerSpaceSurfaceView
        surface={peerSpaceSurface}
        onBack={() => {
          clearPeerSpaceSurface()
          goHome()
        }}
      />
    )
  } else if (view === 'run' && pageAppId && !desktopOwnsRun) {
    page = (
      <RunView
        appId={pageAppId}
        onBack={goHome}
        onGoSettings={(page) => {
          if (isPlayerBuild()) return
          clearShellTab()
          navigateView('settings', 'push', {
            settingsPage: page || 'ai',
          })
        }}
        presentation={appPresentation}
        reloadToken={runReloadToken}
        onEnterLandscape={() => openStandalone(pageAppId)}
        onAppPatched={() => {
          markHostCatalogDirty()
          void refreshApps()
        }}
        paneActive={active}
        hideHostExit={isPlayerBuild()}
      />
    )
  } else if (view === 'run' && desktopOwnsRun) {
    page = null
  } else if (view === 'discover') {
    page = (
      <DiscoverView
        apps={catalogApps}
        onOpenApp={openRun}
        onOpenTrial={openConfirmedTrial}
        onGoSettings={(page) => {
          clearShellTab()
          navigateView('settings', 'push', { settingsPage: page || 'ai' })
        }}
        onCreateFromPrompt={(prompt, opts) =>
          opts?.replayId
            ? startRemix(prompt, opts)
            : beginNewAppStudio({
                seedDraft: prompt,
                autoSubmit: true,
                name: opts?.name,
              })
        }
        onRefresh={refreshApps}
        paneActive={active}
      />
    )
  } else if (view === 'library') {
    page = (
      <LibraryView
        apps={catalogApps}
        hasKey={aiReady}
        onRefresh={refreshApps}
        onOpen={(id, actionId) => openRun(id, actionId ? { actionId } : undefined)}
        onEditApp={(app) => openStudio(app, { intent: 'edit', openChat: true })}
        draft={homeDraft}
        onOpenDraft={() => {
          if (pendingDraftApp) {
            openStudio(pendingDraftApp, { intent: 'draft', openChat: true })
          }
        }}
        onCreate={() => {
          if (librarySurface === 'chats') openVoiceChat()
          else beginNewAppStudio()
        }}
        onCreateFromPrompt={(prompt, opts) =>
          beginNewAppStudio({ seedDraft: prompt, name: opts?.name })
        }
        librarySurface={librarySurface}
        libraryPane={libraryPane}
        libraryPermissionAppId={libraryPermissionAppId}
        onOpenLibraryPane={openLibraryPane}
        onOpenLibraryPermissionApp={openLibraryPermissionApp}
        onCloseLibraryPermissionApp={closeLibraryPermissionApp}
        onCloseLibraryPane={closeLibraryPane}
        onGoBuiltin={
          isOfficialBuiltinShelfEnabled()
            ? () => {
                clearShellTab()
                navigateView('discover', 'push', { discoverPane: 'builtin' })
              }
            : undefined
        }
        onGoSettings={(page) => {
          clearShellTab()
          navigateView('settings', 'push', {
            settingsPage: page || 'ai',
          })
        }}
        onOpenSpeechSettings={
          modulesSettingsEntry
            ? () => {
                clearShellTab()
                navigateView('settings', 'push', { settingsPage: 'speech' })
              }
            : undefined
        }
        detailAppId={libraryDetailAppId}
        onOpenDetail={openLibraryDetail}
        onCloseDetail={closeLibraryDetail}
        onCastToDisplay={castMenuOn ? castAppToDisplay : undefined}
        externalMessage={bootMessage}
        externalError={bootError}
        onClearExternalMessage={() => setBootMessage('')}
        onClearExternalError={() => setBootError('')}
        paneActive={active}
      />
    )
  } else if (view === 'chat') {
    page = (
      <ChatLauncherPage
        onCompatNormalizeScene={() => navigateView('scene', 'replace')}
      />
    )
  } else if (view === 'settings') {
    page = (
      <SettingsView
        paneActive={active}
        onSaved={(next) => {
          setSettings(next)
          if (isFirstRunConnectPending() && hasSavedOwnAiKey(next)) {
            completeFirstRunOwnPath()
            goHome()
          }
        }}
        onHomeChanged={() => {
          markHostCatalogDirty()
          setHomeReload((n) => n + 1)
          void refreshApps()
        }}
        onImmersionChange={setSettingsImmersed}
        onEditSkin={(home) => openStudio(home, { intent: 'edit', openChat: true })}
        onOpenStudio={(app) => openStudio(app, { intent: 'edit', openChat: true })}
        onOpenApp={(id) => {
          markHostCatalogDirty()
          void refreshApps()
          openRun(id)
        }}
      />
    )
  }

  return (
    <>
      {page}
      {mineSheet}
      <HostToast
        message={remixError}
        tone="error"
        onDismiss={() => setRemixError('')}
      />
    </>
  )
}, hostSwipePagePropsEqual)
