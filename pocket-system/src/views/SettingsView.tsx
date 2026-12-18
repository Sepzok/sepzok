import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react'
import { settingsPageTitle } from './settings/pageTitle.ts'
import { renderKernelSettingsPage } from './settings/kernelPages.tsx'
import { renderToolSettingsPage } from './settings/toolPages.tsx'
import { PageBackButton } from '../components/PageBackButton'
import { TextInput } from '../components/Field'
import { HostToast } from '../components/HostToast'
import { OnlineIdentityCard } from '../components/online-settings'
import { SettingsGroup } from '../components/SettingsGroup'
import { SettingsNavRow } from '../components/SettingsNavRow'
import { BackupStatus } from '../components/DataOverview'
import { SearchIcon } from '../components/icons'
import { normalizeSettingsQuery, settingsMatches } from '../lib/settings/search.ts'
import { settingsRootIcon } from '../components/SettingsRootIcon'
import { SettingsSubPage } from '../components/SettingsSubPage'
import { HostCompatNotice } from '../components/HostCompatNotice'
import { AccountNavigation } from '../components/online-settings/promptAccountLogin.ts'
import { cancelStudioLogin } from '../lib/firstRun/studioLogin.ts'
import { bindHelpSettingsOpener } from '../lib/help/open.ts'
import { isAndroidShell } from '../lib/a2hs'
import { appUpdateEnabled } from '../lib/distribution/mode.ts'
import {
  developerOptionsUnlocked as developerHubVisible,
  updateSourceUserEditable,
} from '../lib/settings/developerGate.ts'
import { subscribeDeveloperMode } from '../lib/settings/developerMode.ts'
import {
  playerBootOn,
} from '../lib/capability/query.ts'
import { getCapabilityModule } from '../lib/capability/modules/index.ts'
import { listOnDeviceEngineCatalog } from '../lib/ondevice/engineCatalog.ts'
import {
  ensureGatewayFiber,
  ensureHostPluginFetch,
  listContributions,
} from '../lib/capability'
import {
  findSettingsSection,
  listAboutFilings,
  listRegisteredAiSources,
  listRootFilings,
  listSettingsSections,
} from '../lib/capability/contributions.ts'
import { subscribeHostPlugins } from '../lib/capability/context.ts'
import { collectHostRuntimeInput } from '../lib/capability/input.ts'
import { channelOffersDeviceSettingsSection } from '../lib/capability/plugins/registerOfficial.ts'
import { appendStableIds } from '../lib/settings/appendStableIds.ts'
import {
  backOrHome,
  bindPopstate,
  leaveHostLauncherToHome,
  pushPocketView,
  readPocketHistoryState,
  replacePocketView,
} from '../lib/navHistory'
import { persistLastSession } from '../lib/lastSession'
import { rememberLoginReturn } from '../lib/firstRun/loginReturn.ts'
import {
  canonicalizeSettingsPage,
  isDeveloperSettingsPage,
  isSettingsPage,
  settingsHistoryMode,
  type SettingsPage,
} from '../lib/settingsNav'
import {
  searchableSettingsRoutes,
  settingsRegistryChildren,
  settingsRegistryRoute,
} from '../lib/settingsRegistry.ts'
import {
  captureSettingsPageScroll,
  restoreSettingsPageScroll,
} from '../lib/settings/scrollRestore.ts'
import { settingsRootGroups } from '../lib/settings/rootEntries.ts'
import {
  PLUGIN_NAV_GATED_PAGE_IDS,
  pluginGatedSettingsRouteVisible,
  settingsRedirectForHiddenPage,
} from '../lib/settings/pluginNavVisibility.ts'
import { useHostWorkLayout } from '../hooks/useHostWorkLayout.ts'
import { noteHostLoad } from '../lib/diagnostics/hostLoadTrace.ts'
import { reportProcessError } from '../lib/diagnostics/reportProcessError.ts'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'
import { reportShellDebug, setCachedApkVersion } from '../lib/diagnostics/shellDebug'
import {
  currentHostPagePerf,
  markHostPagePerf,
} from '../lib/diagnostics/hostPagePerf'
import {
  loadAutoCheckState,
  subscribeAutoCheckBadge,
} from '../lib/appUpdate/autoCheck'
import {
  getLocalShellVersion,
  hasAppUpdateBridge,
} from '../lib/appUpdate/transport'
import { overlayBackDepth } from '../lib/overlayBack'
import {
  findUnsavedDraft,
  guardUnsavedLeave,
} from '../lib/settings/unsavedLeave.ts'
import { isByokUiUnlocked } from '../lib/cloud/byokUi.ts'
import { FUSION_CARRIER_LOGIN_BUILD } from '../lib/cloud/fusionLogin.ts'
import { isCloudBuild } from '../lib/cloud/index.ts'
import {
  officialNetworkAllowed,
  officialSettingsPageBlocked,
  settingsPageWithoutOfficialAccount,
} from '../lib/cloud/officialNetwork.ts'
import { onlineConnectionSettingsVisible } from '../lib/cloud/shippingServiceUi.ts'
import { getServiceProfile } from '../lib/cloud/serviceProfile.ts'
import type { LegalDocId } from '../lib/legal/docs.ts'
import {
  loadHostAppearance,
  subscribeHostAppearance,
  type HostAppearance,
} from '../lib/hostAppearance'
import {
  loadHostUiMotion,
  subscribeHostUiMotion,
  type HostUiMotionSpeed,
} from '../lib/hostUiMotion'
import {
  loadLauncherIconPlate,
  subscribeLauncherIconPlate,
  type LauncherIconPlateMode,
} from '../lib/hostLauncherIconPlate'
import {
  loadLauncherIconLook,
  subscribeLauncherIconLook,
  type LauncherIconLook,
} from '../lib/hostLauncherIconLook'
import {
  hasHostWallpaper,
  subscribeHostWallpaper,
} from '../lib/hostWallpaper'
import { afterHostPaint, pulseHostUi } from '../lib/hostUiLane.ts'
import { useAfterHostPaint } from '../hooks/useAfterHostPaint.ts'
import { useLocale, useSetLocale, useT } from '../lib/i18n/react'
import { isHubCapabilityId } from '../lib/llm/aiHubPurposes.ts'
import type { ApiSettings, LlmCapabilityId, PocketApp } from '../types'

function onDeviceModelSettingsVisible(): boolean {
  return (
    !playerBootOn() &&
    listRegisteredAiSources().some((source) => source.kind === 'ondevice')
  )
}

function llmEngineSettingsRow() {
  return listOnDeviceEngineCatalog().find((row) => row.modality === 'llm')
}

function initialSettingsPage(): SettingsPage {
  const state = readPocketHistoryState()
  if (
    state?.view === 'settings' &&
    state.settingsPage &&
    isSettingsPage(state.settingsPage)
  ) {
    return canonicalizeSettingsPage(state.settingsPage)
  }
  return 'root'
}

function goHostHome(): void {
  const go = (window as Window & { __sepzokGoHome?: () => void }).__sepzokGoHome
  if (typeof go === 'function') {
    go()
    return
  }
  replacePocketView('scene')
}

const SETTINGS_ROOT_GROUP_TITLE: Record<string, string> = {
  general: 'settings.root.group.general',
  ai: 'settings.root.group.ai',
  devices: 'settings.root.group.devices',
  privacy: 'settings.root.group.privacy',
  advanced: 'settings.root.group.advanced',
  about: 'settings.root.group.about',
}

interface Props {
  onSaved: (settings: ApiSettings) => void
  onHomeChanged?: () => void
  onImmersionChange?: (immersed: boolean) => void
  onEditSkin?: (home: PocketApp) => void
  onOpenStudio?: (app: PocketApp) => void
  onOpenApp?: (appId: string) => void
  paneActive?: boolean
}

export const SettingsView = memo(function SettingsView({
  onSaved,
  onHomeChanged,
  onImmersionChange,
  onEditSkin: _onEditSkin,
  onOpenStudio: _onOpenStudio,
  onOpenApp,
  paneActive = true,
}: Props) {
  const t = useT()
  const locale = useLocale()
  const setLocale = useSetLocale()
  const [appearance, setAppearance] = useState<HostAppearance>(loadHostAppearance)
  const [transitionSpeed, setTransitionSpeed] = useState<HostUiMotionSpeed>(
    loadHostUiMotion,
  )
  const [iconPlate, setIconPlate] = useState<LauncherIconPlateMode>(
    loadLauncherIconPlate,
  )
  const [iconLook, setIconLook] = useState<LauncherIconLook>(loadLauncherIconLook)
  const [wallpaperOn, setWallpaperOn] = useState(hasHostWallpaper)
  const [aboutHasUpdate, setAboutHasUpdate] = useState(
    () => loadAutoCheckState().updateAvailable,
  )
  const [shellVersionName, setShellVersionName] = useState('')
  const [adsOmitted, setAdsOmitted] = useState(false)
  const [shellVersionFailed, setShellVersionFailed] = useState(false)
  const [shellVersionError, setShellVersionError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState<SettingsPage>(initialSettingsPage)
  const pageRef = useRef(page)
  pageRef.current = page
  const pageElRef = useRef<HTMLDivElement | null>(null)
  const scrollByPageRef = useRef(new Map<string, number>())
  const commitPage = useCallback((next: SettingsPage) => {
    const target = canonicalizeSettingsPage(next)
    const cur = canonicalizeSettingsPage(pageRef.current)
    if (target === cur) return
    captureSettingsPageScroll(cur, pageElRef.current, scrollByPageRef.current)
    setPage(target)
  }, [])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  // Reading the runtime input decrypts the settings blob through the native secure
  // store (a synchronous bridge call). Read it once per page hop or plugin change and
  // share it, instead of once per call site on every render.
  const [pluginsTick, setPluginsTick] = useState(0)
  useEffect(
    () => subscribeHostPlugins(() => setPluginsTick((n) => n + 1)),
    [],
  )
  useEffect(
    () => subscribeDeveloperMode(() => setPluginsTick((n) => n + 1)),
    [],
  )
  const runtimeInput = useMemo(
    () => collectHostRuntimeInput(),
    [page, pluginsTick, paneActive],
  )
  const [hasDeviceSection] = useState(channelOffersDeviceSettingsSection)
  const navOrderRef = useRef(new Map<string, string[]>())
  const sectionOrderRef = useRef(new Map<string, string[]>())
  const searchOrderRef = useRef<string[]>([])
  const [aiProviderId, setAiProviderId] = useState<string | undefined>()
  const [aiModelId, setAiModelId] = useState<string | undefined>()
  const [aiCapabilityId, setAiCapabilityId] = useState<
    LlmCapabilityId | undefined
  >()
  const [legalDocId, setLegalDocId] = useState<LegalDocId | undefined>()
  const [speechItemId, setSpeechItemId] = useState<string | undefined>()
  const [onDeviceModelId, setOnDeviceModelId] = useState<string | undefined>()
  const [moduleId, setModuleId] = useState<string | undefined>()
  const [sessionInspectorId, setSessionInspectorId] = useState<
    string | undefined
  >()
  const [sessionInspectorTitle, setSessionInspectorTitle] = useState<
    string | undefined
  >()

  useEffect(() => {
    noteHostLoad('settings_mount')
  }, [])

  // Keyed on the root/subpage boundary only. Keying on `page` re-ran this on every
  // subpage hop, which re-rendered the app shell (cleanup false, then true) each time.
  const immersed = page !== 'root'
  useLayoutEffect(() => {
    onImmersionChange?.(immersed)
    return () => onImmersionChange?.(false)
  }, [immersed, onImmersionChange])

  useEffect(() => subscribeHostAppearance(setAppearance), [])
  useEffect(() => subscribeHostUiMotion(setTransitionSpeed), [])
  useEffect(() => subscribeLauncherIconPlate(setIconPlate), [])
  useEffect(() => subscribeLauncherIconLook(setIconLook), [])
  useEffect(() => subscribeHostWallpaper(() => setWallpaperOn(hasHostWallpaper())), [])
  useEffect(
    () =>
      subscribeAutoCheckBadge(() => {
        setAboutHasUpdate(loadAutoCheckState().updateAvailable)
      }),
    [],
  )

  useEffect(() => {
    if (!paneActive) return
    if (!hasAppUpdateBridge()) {
      setCachedApkVersion('no-bridge')
      setShellVersionName('')
      setShellVersionError(t('errors.appUpdate.bridgeUnavailable'))
      setShellVersionFailed(true)
      setAdsOmitted(false)
      return
    }
    void getLocalShellVersion()
      .then((v) => {
        setCachedApkVersion(v.versionName)
        setAdsOmitted(v.adsOmitted === true)
        if (!v.versionName) {
          setShellVersionName('')
          setShellVersionError(t('settings.update.err.readVersionEmpty'))
          setShellVersionFailed(true)
          return
        }
        setShellVersionName(v.versionName)
        setShellVersionError('')
        setShellVersionFailed(false)
      })
      .catch((err: unknown) => {
        const reason = recordAndSoftMessage(err, { kind: 'host', tags: ['settings-version'] })
        setCachedApkVersion('err')
        setShellVersionName('')
        setShellVersionError(reason)
        setShellVersionFailed(true)
        setAdsOmitted(false)
      })
  }, [paneActive])

  const openSettingsPageNow = useCallback(
    (
      next: SettingsPage,
      opts?: {
        providerId?: string
        modelId?: string
        capabilityId?: LlmCapabilityId
        legalDocId?: LegalDocId
        sessionId?: string
        sessionTitle?: string
        speechItemId?: string
        onDeviceModelId?: string
        moduleId?: string
      },
    ) => {
      let target = settingsPageWithoutOfficialAccount(
        canonicalizeSettingsPage(next),
      ) as SettingsPage
      const memoryLegacyLanding =
        next === 'ondevice-memory' ||
        next === 'speech-advanced' ||
        target === 'ondevice-memory'
      let memoryModuleLanding = false
      if (memoryLegacyLanding) {
        target = 'modules-item'
        memoryModuleLanding = true
      }
      let providerId = opts?.providerId
      if (!officialNetworkAllowed() && providerId === 'pocket_official') {
        target = 'ai'
        providerId = undefined
      }
      // Legacy ai-byok* → ai; locked BYOK provider detail → AI hub.
      if (!isByokUiUnlocked()) {
        if (
          next === 'ai-byok' ||
          String(next).startsWith('ai-byok-') ||
          ((target === 'ai-provider' || target === 'ai-provider-model') &&
            providerId &&
            providerId !== 'pocket_official')
        ) {
          target = 'ai'
          if (target === 'ai') providerId = undefined
        }
      }
      if (providerId) setAiProviderId(providerId)
      if (opts?.modelId) setAiModelId(opts.modelId)
      if (opts?.capabilityId && isHubCapabilityId(opts.capabilityId)) {
        setAiCapabilityId(opts.capabilityId)
      }
      if (opts?.legalDocId) setLegalDocId(opts.legalDocId)
      if (opts?.sessionId) {
        setSessionInspectorId(opts.sessionId)
        setSessionInspectorTitle(opts.sessionTitle)
      }
      if (opts?.speechItemId) setSpeechItemId(opts.speechItemId)
      if (opts?.onDeviceModelId) setOnDeviceModelId(opts.onDeviceModelId)
      if (opts?.moduleId) {
        setModuleId(opts.moduleId)
        setSpeechItemId(opts.moduleId)
        const mod = getCapabilityModule(opts.moduleId)
        if (mod?.slot === 'llm' && mod.install === 'pack') {
          setOnDeviceModelId(opts.moduleId)
        }
      } else if (memoryModuleLanding) {
        const engineRow = llmEngineSettingsRow()
        if (engineRow) {
          setModuleId(engineRow.id)
          setSpeechItemId(engineRow.id)
          setOnDeviceModelId(engineRow.id)
        }
      }
      const cur = pageRef.current
      if (
        target === cur &&
        !providerId &&
        !opts?.modelId &&
        !opts?.capabilityId &&
        !opts?.legalDocId &&
        !opts?.sessionId &&
        !opts?.speechItemId &&
        !opts?.onDeviceModelId &&
        !opts?.moduleId
      ) {
        return
      }
      if (target === 'online-account') {
        rememberLoginReturn({ view: 'settings' })
      }
      pulseHostUi('settings_open')
      const mode = settingsHistoryMode(cur, target)
      if (mode === 'push') {
        pushPocketView('settings', { settingsPage: target })
      } else if (mode === 'replace') {
        replacePocketView('settings', { settingsPage: target })
      }
      persistLastSession({ view: 'settings' })
      reportShellDebug({
        phase: 'settings_open',
        persist: false,
        data: {
          from: cur,
          to: target,
          mode,
          overlay: overlayBackDepth(),
        },
      })
      markHostPagePerf('settings_open', { from: cur, to: target, mode })
      noteHostLoad('settings_open', undefined, { from: cur, to: target, mode })
      commitPage(target)
    },
    [commitPage],
  )

  // Every settings-page change goes through the unsaved-draft gate first.
  const openSettingsPage = useCallback(
    (...args: Parameters<typeof openSettingsPageNow>) => {
      if (guardUnsavedLeave(() => openSettingsPageNow(...args))) return
      openSettingsPageNow(...args)
    },
    [openSettingsPageNow],
  )

  useEffect(() => {
    if (page === 'developer-session' && !sessionInspectorId) {
      openSettingsPage('developer-sessions')
    }
    if (
      (page === 'speech-input-item' || page === 'speech-output-item') &&
      !speechItemId
    ) {
      openSettingsPage('modules')
    }
    if (
      (page === 'ondevice-memory' || page === 'speech-advanced') &&
      onDeviceModelSettingsVisible()
    ) {
      openSettingsPage(page)
    }
    if ((page === 'ai-ondevice-model' || page === 'modules-item') && !moduleId && !onDeviceModelId && !speechItemId) {
      openSettingsPage('modules')
    }
    const hideOnDeviceModels = !onDeviceModelSettingsVisible()
    if (hideOnDeviceModels) {
      if (
        page === 'ai-ondevice' ||
        page === 'ai-ondevice-model' ||
        page === 'ai-ondevice-image' ||
        page === 'ondevice-memory'
      ) {
        openSettingsPage('ai-input')
      } else if (
        page === 'speech-advanced' ||
        page === 'speech-engine' ||
        page === 'speech-emotion-engine'
      ) {
        openSettingsPage('modules')
      }
    }
    if (!developerHubVisible()) {
      if (isDeveloperSettingsPage(page)) {
        openSettingsPage('root')
      } else if (page === 'speech-advanced') {
        openSettingsPage('modules')
      }
    }
    const updatePage =
      page === 'application-update' ||
      page === 'application-update-source' ||
      page === 'application-update-auto'
    if (updatePage && (!isAndroidShell() || !appUpdateEnabled())) {
      openSettingsPage(isAndroidShell() ? 'appVersion' : 'about')
    } else if (page === 'application-update-source' && !updateSourceUserEditable()) {
      openSettingsPage('application-update')
    } else if (page === 'appVersion' && !isAndroidShell()) {
      openSettingsPage('about')
    }
  }, [page, sessionInspectorId, speechItemId, onDeviceModelId, openSettingsPage])

  useEffect(() => bindHelpSettingsOpener((next) => openSettingsPage(next)), [
    openSettingsPage,
  ])

  useEffect(() => {
    if (!paneActive) return
    const cur = readPocketHistoryState()
    if (cur?.view === 'settings' && !cur.settingsPage) {
      replacePocketView('settings', { settingsPage: 'root' })
    }
  }, [paneActive])

  useEffect(() => {
    if (!paneActive) return
    commitPage(initialSettingsPage())
  }, [paneActive, commitPage])

  useEffect(() => {
    if (!paneActive) return
    return bindPopstate((state) => {
      if (state?.view !== 'settings') return
      const next =
        state.settingsPage && isSettingsPage(state.settingsPage)
          ? canonicalizeSettingsPage(state.settingsPage)
          : 'root'
      if (findUnsavedDraft()) {
        // Browser history already moved: put the edited page back, then ask.
        pushPocketView('settings', { settingsPage: pageRef.current })
        guardUnsavedLeave(() => {
          replacePocketView('settings', { settingsPage: next })
          persistLastSession({ view: 'settings' })
          commitPage(next)
        })
        return
      }
      pulseHostUi('settings_popstate')
      reportShellDebug({
        phase: 'settings_popstate',
        persist: false,
        data: {
          from: pageRef.current,
          to: next,
          overlay: overlayBackDepth(),
        },
      })
      persistLastSession({ view: 'settings' })
      commitPage(next)
    })
  }, [paneActive, commitPage])

  const goBackNow = useCallback(() => {
    pulseHostUi('settings_back')
    const from = pageRef.current
    const via =
      from === 'root'
        ? leaveHostLauncherToHome(goHostHome)
        : backOrHome(goHostHome)
    reportShellDebug({
      phase: 'settings_back',
      persist: false,
      data: {
        from,
        overlay: overlayBackDepth(),
        via,
      },
    })
    return true
  }, [])

  // Single back entry for settings (top bar, Android back via __sepzokSettingsBack).
  // Unsaved draft: returns true to swallow this back and asks first.
  const goBack = useCallback(() => {
    if (guardUnsavedLeave(() => goBackNow())) return true
    return goBackNow()
  }, [goBackNow])

  useEffect(() => {
    if (!paneActive) return
    const w = window as Window & { __sepzokSettingsBack?: () => boolean }
    w.__sepzokSettingsBack = goBack
    return () => {
      delete w.__sepzokSettingsBack
    }
  }, [goBack, paneActive])

  const pageTitle = (p: SettingsPage): string =>
    settingsPageTitle(p, t, {
      moduleId,
      speechItemId,
      onDeviceModelId,
      aiCapabilityId,
      sessionInspectorTitle,
      runtimeInput,
    })

  const dismissToast = useCallback(() => setMessage(''), [])
  const dismissErrorToast = useCallback(() => setError(''), [])
  const showSettingsError = useCallback((msg: string) => {
    setMessage('')
    if (msg.trim()) {
      reportProcessError(msg, { kind: 'host', tags: ['settings'] })
    }
    setError(msg)
  }, [])
  const banners = (
    <>
      <HostToast message={message} onDismiss={dismissToast} />
      <HostToast message={error} tone="error" onDismiss={dismissErrorToast} />
    </>
  )

  const effectivePage = canonicalizeSettingsPage(page)
  const accountActive = paneActive && effectivePage === 'online-account'
  const accountOwner = useRef(0)
  useEffect(() => {
    if (!accountActive) return
    const owner = ++accountOwner.current
    return () => queueMicrotask(() => {
      if (owner === accountOwner.current) cancelStudioLogin()
    })
  }, [accountActive])
  useEffect(() => {
    if (!paneActive) return
    if (!officialSettingsPageBlocked(effectivePage)) return
    openSettingsPage('ai')
  }, [paneActive, effectivePage, openSettingsPage])
  useEffect(() => {
    // No devices plugin => the 设备与互联 hub does not exist.
    if (effectivePage === 'device-connections' && !hasDeviceSection) {
      commitPage('root')
      return
    }
    if (!effectivePage.startsWith('plugin:')) return
    if (findSettingsSection(effectivePage, runtimeInput)) return
    // Plugin section gone (removed / stale deep link): fall back to its hub.
    commitPage(hasDeviceSection ? 'device-connections' : 'root')
  }, [effectivePage, hasDeviceSection, runtimeInput, commitPage])
  useEffect(() => {
    if (!paneActive) return
    const redirect = settingsRedirectForHiddenPage(effectivePage, runtimeInput)
    if (redirect && redirect !== effectivePage) {
      commitPage(redirect)
    }
  }, [paneActive, effectivePage, runtimeInput, commitPage])
  // One paint gate for the settings shell — not per subpage (avoids empty frame).
  const bodyReady = useAfterHostPaint('settings')
  useHostWorkLayout('settings_view', { page: effectivePage, bodyReady }, paneActive)

  const restoreKey =
    effectivePage === 'root' || bodyReady ? effectivePage : null
  useLayoutEffect(() => {
    if (!restoreKey) return
    restoreSettingsPageScroll(
      restoreKey,
      pageElRef.current,
      scrollByPageRef.current,
    )
  }, [restoreKey])

  useEffect(() => {
    if (!paneActive) return
    const aiRelated =
      effectivePage === 'ai' ||
      effectivePage === 'ai-input' ||
      effectivePage.startsWith('ai-') ||
      effectivePage.startsWith('gateway') ||
      effectivePage === 'device-connections'
    if (!aiRelated) return
    ensureGatewayFiber()
    void ensureHostPluginFetch()
  }, [paneActive, effectivePage])

  useEffect(() => {
    if (!paneActive) return
    markHostPagePerf(bodyReady ? 'settings_body_ready' : 'settings_body_wait', {
      page: effectivePage,
    })
  }, [paneActive, bodyReady, effectivePage])

  useEffect(() => {
    if (!paneActive) return
    if (effectivePage !== 'root') return
    afterHostPaint(() => {
      const session = currentHostPagePerf()
      const paintMs = session
        ? Math.round(
            (typeof performance !== 'undefined' &&
            typeof performance.now === 'function'
              ? performance.now()
              : Date.now()) - session.started,
          )
        : undefined
      reportShellDebug({
        phase: 'settings_root_painted',
        persist: false,
        data: { paintMs, page: effectivePage },
      })
      markHostPagePerf('settings_root_painted', { paintMs, page: effectivePage })
    })
  }, [paneActive, effectivePage])

  const languageLabel =
    locale === 'en' ? t('chrome.language.en') : t('chrome.language.zhCN')
  const registryRouteVisible = (id: SettingsPage): boolean => {
    if (officialSettingsPageBlocked(id)) return false
    if (id === 'ondevice-memory' && !onDeviceModelSettingsVisible()) return false
    if (isDeveloperSettingsPage(id)) return developerHubVisible()
    if (id === 'online-app-backup' || id === 'online-legal') {
      return isCloudBuild() && getServiceProfile() === 'official'
    }
    if (id === 'online-connection') {
      return onlineConnectionSettingsVisible()
    }
    // Installed app: version is always listed. Update only when this channel can install one.
    if (id === 'appVersion') return isAndroidShell()
    if (id === 'application-update') return isAndroidShell() && appUpdateEnabled()
    if (id === 'application-update-source') return updateSourceUserEditable()
    if (id === 'device-connections' && !hasDeviceSection) return false
    if (!pluginGatedSettingsRouteVisible(id, runtimeInput)) return false
    return true
  }
  const aboutFilings = listAboutFilings(runtimeInput)
  const rootFilings = listRootFilings(runtimeInput)
  const previewKeyFor = (id: SettingsPage, previewKey?: string) =>
    id === 'about' &&
    FUSION_CARRIER_LOGIN_BUILD &&
    aboutFilings.length > 0
      ? 'settings.hub.about.previewWithFiling'
      : previewKey
  const registryRows = (
    parent: SettingsPage,
    ids?: readonly SettingsPage[],
    details: Partial<Record<SettingsPage, string>> = {},
    showPreview = true,
  ): ReactElement[] => {
    const visible = settingsRegistryChildren(parent).filter(
      (item) => item.titleKey && registryRouteVisible(item.id),
    )
    const rows = ids
      ? ids.flatMap((id) => {
          const item = visible.find((row) => row.id === id)
          return item ? [item] : []
        })
      : visible
    return rows.map((item) => {
      const previewKey = previewKeyFor(item.id, item.previewKey)
      return (
        <SettingsNavRow
          key={item.id}
          title={t(item.titleKey!)}
          className={item.id === 'online-app-backup' ? 'settings-backup-row' : undefined}
          preview={
            item.id === 'online-app-backup' ? <BackupStatus /> :
              showPreview && previewKey ? t(previewKey) : undefined
          }
          detail={details[item.id]}
          leading={parent === 'root' ? settingsRootIcon(item.id) : undefined}
          onClick={() => openSettingsPage(item.id)}
        />
      )
    })
  }
  const contributedNavRows = (
    parents: readonly SettingsPage[],
    filter?: (contribution: import('../lib/capability/contributions.ts').HostContribution) => boolean,
    pageIds?: ReadonlySet<SettingsPage>,
  ): ReactElement[] => {
    // A page never lists a row that opens itself.
    const seen = new Set<SettingsPage>([
      effectivePage,
      ...parents.flatMap((parent) =>
        settingsRegistryChildren(parent)
          .map((item) => item.id)
          .filter((id) => !PLUGIN_NAV_GATED_PAGE_IDS.has(id)),
      ),
    ])
    const items = parents
      .flatMap((parent) =>
        listContributions('settings.nav', {
          input: runtimeInput,
          parent,
        }),
      )
      .flatMap((contribution) => {
        const nav = contribution.settingsNav
        if (!nav || seen.has(nav.targetPage)) return []
        if (filter && !filter(contribution)) return []
        if (pageIds && !pageIds.has(nav.targetPage)) return []
        seen.add(nav.targetPage)
        return [{ id: contribution.id, nav }]
      })
    const key = parents.join('\0')
    const ids = appendStableIds(
      navOrderRef.current.get(key) ?? [],
      items.map((item) => item.id),
    )
    navOrderRef.current.set(key, ids)
    const byId = new Map(items.map((item) => [item.id, item]))
    return ids.flatMap((id) => {
      const item = byId.get(id)
      if (!item) return []
      return [
        <SettingsNavRow
          key={item.id}
          title={t(item.nav.titleKey)}
          preview={item.nav.previewKey ? t(item.nav.previewKey) : undefined}
          leading={
            parents.includes('root')
              ? settingsRootIcon(item.nav.targetPage)
              : undefined
          }
          onClick={() => openSettingsPage(item.nav.targetPage)}
        />,
      ]
    })
  }
  // Plugin settings.section rows for one hub group (`when` already applied by the list).
  // Later sections append. They do not sort into rows already on screen.
  const contributedHubRows = (group: string): ReactElement[] => {
    const sections = listSettingsSections(runtimeInput).filter(
      (section) => section.group === group,
    )
    const ids = appendStableIds(
      sectionOrderRef.current.get(group) ?? [],
      sections.map((section) => section.id),
    )
    sectionOrderRef.current.set(group, ids)
    const byId = new Map<string, (typeof sections)[number]>(
      sections.map((section) => [section.id, section]),
    )
    return ids.flatMap((id) => {
      const section = byId.get(id)
      if (!section) return []
      return [
        <SettingsNavRow
          key={section.id}
          title={t(section.titleKey)}
          preview={
            section.descriptionKey ? t(section.descriptionKey) : undefined
          }
          onClick={() => openSettingsPage(section.id)}
        />,
      ]
    })
  }
  const accountExtraRows = (): ReactElement[] => [
    ...(onlineConnectionSettingsVisible()
      ? registryRows('online-account', ['online-connection'])
      : []),
    ...contributedNavRows(['online-account', 'account-cloud']),
  ]
  const normalizedSearch = normalizeSettingsQuery(searchQuery)
  const searchResults = normalizedSearch
    ? searchableSettingsRoutes()
        .filter((item) => registryRouteVisible(item.id))
        .filter((item) => {
          const previewKey = previewKeyFor(item.id, item.previewKey)
          const haystack = [
            item.titleKey ? t(item.titleKey) : '',
            previewKey ? t(previewKey) : '',
            ...(item.searchTerms ?? []),
            ...(item.id === 'about'
              ? aboutFilings.flatMap((filing) => filing.keywords ?? [])
              : []),
          ]
          return settingsMatches(haystack, normalizedSearch)
        })
        .sort((a, b) => {
          const matchesTitle = (key?: string) => {
            if (!key) return 0
            const title = normalizeSettingsQuery(t(key))
            return title === normalizedSearch ? 2 : title.includes(normalizedSearch) ? 1 : 0
          }
          return matchesTitle(b.titleKey) - matchesTitle(a.titleKey)
        })
    : []
  const contributedSearchResults = normalizedSearch
    ? listSettingsSections(runtimeInput)
        .filter((section) => section.group === 'devices')
        .filter((section) => {
          const haystack = [
            t(section.titleKey),
            section.descriptionKey ? t(section.descriptionKey) : '',
            ...(section.keywords ?? []),
          ]
          return settingsMatches(haystack, normalizedSearch)
        })
    : []

  if (effectivePage !== 'root') {
    const title = pageTitle(effectivePage)
    let body: ReactNode = null
    const contributedSection = findSettingsSection(effectivePage, runtimeInput)

    if (contributedSection) {
      const Page = contributedSection.Page
      body = <Page />
    } else {
      const kernelBody = renderKernelSettingsPage(effectivePage, {
        registryRows,
        contributedRows: contributedHubRows,
        contributedNavRows,
        runtimeInput,
        t,
        appearance,
        transitionSpeed,
        wallpaperOn,
        iconPlate,
        iconLook,
        aboutFilings,
        shellVersionName,
        locale,
        setLocale,
        goBack,
        setMessage,
        setTransitionSpeed,
        showSettingsError,
        openSettingsPage,
        onOpenApp,
      })
      if (kernelBody) {
        body = kernelBody
      } else {
        const toolBody = renderToolSettingsPage(
          effectivePage,
          {
            t,
            runtimeInput,
            registryRouteVisible,
            registryRows,
            contributedNavRows,
            openSettingsPage,
            onSaved,
            onHomeChanged,
            onGatewayNavigate: () => {},
            goBack,
            setMessage,
            setError,
            showSettingsError,
            aiProviderId,
            aiModelId,
            aiCapabilityId,
            moduleId,
            speechItemId,
            onDeviceModelId,
            sessionInspectorId,
            shellVersionName,
            shellVersionFailed,
            shellVersionError,
            adsOmitted,
            onDeviceModelSettingsVisible,
            llmEngineSettingsRow,
            accountExtraRows,
            onOpenApp,
            legalDocId,
          },
          runtimeInput,
        )
        if (toolBody) body = toolBody
      }
    }

    return (
      <div
        ref={pageElRef}
        className="page settings-page settings-page-immersed"
        inert={!paneActive ? true : undefined}
      >
        <SettingsSubPage
          title={title}
          onBack={goBack}
          bodyClassName={
            effectivePage === 'about' || effectivePage === 'online-account'
              ? 'settings-subpage-body--stack'
              : effectivePage === 'legal-doc'
                ? 'settings-subpage-body--legal-doc'
                : undefined
          }
        >
          {banners}
          <AccountNavigation.Provider value={openSettingsPage}>
            {bodyReady ? body : null}
          </AccountNavigation.Provider>
        </SettingsSubPage>
      </div>
    )
  }

  return (
    <div
      ref={pageElRef}
      className="page settings-page host-page"
      inert={!paneActive ? true : undefined}
    >
      <header className="host-page-head host-page-head-back">
        <PageBackButton onClick={() => goBack()} />
        <h1 className="host-page-title">{t('settings.root.title')}</h1>
      </header>
      {banners}
      <HostCompatNotice surface="settings-root" />
      <div className="settings-groups" data-settings-root="">
        <div className="settings-search" role="search">
          <span className="settings-search-icon" aria-hidden="true"><SearchIcon /></span>
          <TextInput
            className="settings-search-input"
            value={searchQuery}
            inputMode="search"
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || !searchQuery || event.nativeEvent.isComposing) return
              event.stopPropagation()
              event.preventDefault()
              setSearchQuery('')
            }}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t('settings.search.placeholder')}
            aria-label={t('settings.search.label')}
            autoComplete="off"
          />
          {searchQuery ? (
            <button
              type="button"
              className="settings-search-clear"
              onClick={(event) => {
                setSearchQuery('')
                event.currentTarget.parentElement?.querySelector('input')?.focus()
              }}
            >
              {t('settings.search.clear')}
            </button>
          ) : null}
        </div>

        {normalizedSearch ? (
          searchResults.length || contributedSearchResults.length ? (
            <SettingsGroup title={t('settings.search.results')}>
              {searchResults.map((item) => {
                const parent = settingsRegistryRoute(item.parent)
                const previewKey = previewKeyFor(item.id, item.previewKey)
                return (
                  <SettingsNavRow
                    key={item.id}
                    leading={settingsRootIcon(item.id) ?? settingsRootIcon(item.parent) ?? settingsRootIcon('root')}
                    title={t(item.titleKey!)}
                    preview={
                      parent?.titleKey
                        ? t(parent.titleKey)
                        : previewKey
                          ? t(previewKey)
                          : undefined
                    }
                    onClick={() => openSettingsPage(item.id)}
                  />
                )
              })}
              {(() => {
                const ids = appendStableIds(
                  searchOrderRef.current,
                  contributedSearchResults.map((section) => section.id),
                )
                searchOrderRef.current = ids
                const byId = new Map<
                  string,
                  (typeof contributedSearchResults)[number]
                >(
                  contributedSearchResults.map((section) => [section.id, section]),
                )
                return ids.flatMap((id) => {
                  const section = byId.get(id)
                  if (!section) return []
                  return [
                    <SettingsNavRow
                      key={section.id}
                      leading={settingsRootIcon('device-connections')}
                      title={t(section.titleKey)}
                      preview={t('settings.hub.deviceConnections')}
                      onClick={() => openSettingsPage(section.id)}
                    />,
                  ]
                })
              })()}
            </SettingsGroup>
          ) : (
            <p className="settings-search-empty" role="status">
              {t('settings.search.empty')}
            </p>
          )
        ) : (
          <>
            {officialNetworkAllowed() ? (
              <SettingsGroup>
                <OnlineIdentityCard onNavigate={openSettingsPage} />
                {contributedNavRows(
                  ['root'],
                  undefined,
                  new Set<SettingsPage>(['points-manage']),
                )}
              </SettingsGroup>
            ) : null}

            {settingsRootGroups({
              hasDeviceSection,
              advancedVisible: developerHubVisible(),
            }).map((group) => (
              <SettingsGroup
                key={group.id}
                ariaLabel={t(SETTINGS_ROOT_GROUP_TITLE[group.id])}
              >
                {registryRows(
                  'root',
                  group.entries,
                  group.id === 'general'
                    ? {
                        language: languageLabel,
                        personalization: t(`settings.appearance.${appearance}`),
                      }
                    : group.id === 'about' &&
                        aboutHasUpdate &&
                        appUpdateEnabled() &&
                        isAndroidShell()
                      ? { about: t('settings.hub.about.hasUpdate') }
                      : {},
                  false,
                )}
                {group.id === 'ai'
                  ? contributedNavRows(
                      ['root'],
                      undefined,
                      new Set<SettingsPage>(['modules']),
                    )
                  : null}
              </SettingsGroup>
            ))}
          </>
        )}
        {rootFilings.map((filing) => (
          <a
            key={`${filing.pluginId}:${filing.id}`}
            className="settings-root-filing"
            data-testid="settings-root-filing"
            href={filing.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t(filing.labelKey)}
          >
            {filing.number}
          </a>
        ))}
      </div>
    </div>
  )
})
