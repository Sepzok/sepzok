import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useStudioAskHandlers } from './studio/view/useStudioAskHandlers.ts'
import { useCompanionShowcase } from './studio/view/useCompanionShowcase.ts'
import { useStudioChatActions } from './studio/view/useStudioChatActions.ts'
import { useStudioCreateImIntent } from './studio/view/useStudioCreateImIntent.ts'
import { useStudioCreateNav, useStudioCreatePageState } from './studio/view/useStudioCreateNav.tsx'
import {
  useStudioDockChrome,
  useStudioDockPublish,
  useStudioDockSpeech,
  useStudioDockState,
} from './studio/view/useStudioDock.ts'
import { useStudioDraftPatch } from './studio/view/useStudioDraftPatch.ts'
import { useStudioHomeHint, useStudioHomeOffer } from './studio/view/useStudioHomeHint.ts'
import { useStudioHostEffects } from './studio/view/useStudioHostEffects.ts'
import { useStudioHud } from './studio/view/useStudioHud.tsx'
import { useStudioIdeaScopeCollapse, useStudioIdeaScopePicks, useStudioIdeaScopeState } from './studio/view/useStudioIdeaScope.ts'
import { useStudioIdeaScopeQuota } from './studio/view/useStudioIdeaScopeQuota.ts'
import { useStudioCreatePointsGate } from './studio/view/useStudioCreatePointsGate.tsx'
import { isEmptyStarterApp } from '../lib/studio/emptyStarter.ts'
import { useStudioIdeaScopeSend } from './studio/view/useStudioIdeaScopeSend.ts'
import { useStudioIdeaScopeSendBar } from './studio/view/useStudioIdeaScopeSendBar.tsx'
import { useStudioIdeaScopeActions } from './studio/view/useStudioIdeaWork.tsx'
import { useStudioPersistWatchers } from './studio/view/useStudioPersistWatchers.ts'
import { useStudioPlanFloors } from './studio/view/useStudioPlanFloors.tsx'
import { useStudioPreview } from './studio/view/useStudioPreview.ts'
import { useStudioRestoreActions, useStudioRestoreState } from './studio/view/useStudioRestore.ts'
import { useStudioRunInput } from './studio/view/useStudioRunInput.ts'
import { useStudioSessionChrome } from './studio/view/useStudioSessionChrome.ts'
import { StudioViewStage } from './studio/view/StudioViewStage.tsx'
import { syncCreateDraftOnAppIdChange } from './studio/view/syncCreateDraftOnAppIdChange.ts'
import { useStudioComposerShared } from './studio/view/useStudioComposerShared.ts'
import {
  useStudioPluginFloorsTick,
  useStudioPluginHostAfterRun,
  useStudioPluginHostRefs,
  useStudioPluginHostWire,
} from './studio/view/useStudioPluginHost.ts'
import { useStudioPreviewOverlayReset } from './studio/view/useStudioPreviewOverlayReset.ts'
import { useStudioPanel } from './studio/view/useStudioPanel.ts'
import { useStudioPersist } from './studio/view/useStudioPersist.ts'

import { useStudioAuthEffects, useStudioAuthState } from './studio/view/useStudioAuth.ts'
import { useStudioModelDevPrefs, useStudioModelPicker, useStudioModelState } from './studio/view/useStudioModel.ts'

import {
  createPreviewMode as readCreatePreviewMode,
  subscribeCreatePreviewMode,
} from '../lib/studio/createPreviewStack.ts'

import { createLook as readCreateLook, subscribeCreateLook } from '../lib/studio/createLook.ts'

import { useHostSpeechInput } from '../lib/speech/speechBridge.generated.ts'

import { hydrateCreateDraft, type CreateDraftSnapshot } from '../lib/studio/createBrief.ts'

import type { MessageDetail } from './studio/studioChatHelpers'

import { isSessionUsageDisplayEnabled } from '../lib/llm/sessionUsageDisplay.ts'

import { usePackApkAvailable } from '../lib/player/packApk.ts'


import { useAppStudioRun } from './studio/useAppStudioRun.ts'

import type { PickedImage } from '../lib/pickImageFiles'

import type { PocketApp } from '../types'
import { useT } from '../lib/i18n/react'

import type { StudioViewProps } from './studio/StudioViewProps'
export type { StudioViewProps } from './studio/StudioViewProps'

export function StudioView({
  app,
  settings,
  onAppChange,
  onBack,
  onGoSettings,
  onOpenNearbyReceive,
  onOpenDraw: _onOpenDraw,
  onUseApp,
  onAppsRefresh,
  pendingCreate = false,
  openedFromRun: _openedFromRun = false,
  onPendingCreateCommitStart,
  onPendingCreateCommitted,
  initialDraft = '',
  autoSubmit = false,
  initialIdeaHandoff = false,
  initialImages,
  initialOpenChat = false,
  initialIntent,
  createGuidePhase = null,
  onCreateGuideSent,
  onCreateGuideBuildDone,
  sessionActive = true,
  onForkCreate,
  workbench: workbenchProp,
  useRun = useAppStudioRun,
}: StudioViewProps) {
  const studioBag: Record<string, any> = {
    app,
    settings,
    onAppChange,
    onBack,
    onGoSettings,
    onOpenNearbyReceive,
    _onOpenDraw,
    onUseApp,
      onAppsRefresh,
    pendingCreate,
    _openedFromRun,
    onPendingCreateCommitStart,
    onPendingCreateCommitted,
    initialDraft,
    autoSubmit,
    ideaHandoff: initialIdeaHandoff,
    initialImages,
    initialOpenChat,
    initialIntent,
    createGuidePhase,
    onCreateGuideSent,
    onCreateGuideBuildDone,
    sessionActive,
    onForkCreate,
    workbenchProp,
    useRun,
  }
  const tr = useT()
  Object.assign(studioBag, { tr })
  const packApkReady = usePackApkAvailable()
  Object.assign(studioBag, { packApkReady })
  const [showSessionUsage, setShowSessionUsage] = useState(() =>
    isSessionUsageDisplayEnabled(),
  )
  Object.assign(studioBag, { showSessionUsage, setShowSessionUsage })
  const [draft, setDraft] = useState(initialDraft)
  Object.assign(studioBag, { draft, setDraft })
  const composerDraftRef = useRef(draft)
  Object.assign(studioBag, { composerDraftRef })
  composerDraftRef.current = draft
  const [draftImages, setDraftImages] = useState<PickedImage[]>(
    () => initialImages ?? [],
  )
  Object.assign(studioBag, { draftImages, setDraftImages })
  const [composerError, setComposerError] = useState('')
  Object.assign(studioBag, { composerError, setComposerError })
  const {
    voiceAvailable,
    mode: voiceMode,
    setMode: setVoiceMode,
    recognizeWav,
    ondeviceAsrReady,
  } = useHostSpeechInput()
  Object.assign(studioBag, { voiceAvailable, voiceMode, setVoiceMode, recognizeWav, ondeviceAsrReady })
  const [error, setErrorState] = useState('')
  Object.assign(studioBag, { error, setErrorState })
  const [errorDetail, setErrorDetail] = useState('')
  Object.assign(studioBag, { errorDetail, setErrorDetail })
  const setError = useCallback((message: string, detail?: string) => {
    const soft = String(message ?? '')
    setErrorState(soft)
    const next =
      soft.trim() && detail?.trim() && detail.trim() !== soft.trim()
        ? detail.trim()
        : ''
    setErrorDetail(next)
  }, [])
  Object.assign(studioBag, { setError })
  /** Everyday empty-create: show awaitSend tip after picker fills draft (not a guide phase). */
  const [promptFilledHint, setPromptFilledHint] = useState(false)
  Object.assign(studioBag, { promptFilledHint, setPromptFilledHint })
  const [captureImage, setCaptureImage] = useState<string | null>(null)
  Object.assign(studioBag, { captureImage, setCaptureImage })
  const [captureBusy, setCaptureBusy] = useState(false)
  Object.assign(studioBag, { captureBusy, setCaptureBusy })
  const isolatePreviewRef = useRef(false)
  Object.assign(studioBag, { isolatePreviewRef })
  const beginStudioPreviewCaptureRef = useRef<() => void>(() => {})
  Object.assign(studioBag, { beginStudioPreviewCaptureRef })
  /** Empty-create write-first path — wrap draft on first send. */
  const [pickerCustomActive] = useState(false)
  Object.assign(studioBag, { pickerCustomActive })
  const createDraftRef = useRef<CreateDraftSnapshot>(
    hydrateCreateDraft(app.createDraft),
  )
  Object.assign(studioBag, { createDraftRef })
  const {
    lastPersistedDraftRef,
    lastPersistedFilesRef,
    lastCodePersistRef,
    createSaveBusy,
    createSaveFailed,
    appRef,
    liveCreatePlanRef,
    persistChain,
    dismissPendingAskRef,
    nameDraftRef,
    setNameDraftRef,
    ideaActionCatalogRef,
    committedRef,
    persist,
    persistLauncherReveal,
    saveCreateDiscussion,
    commitPendingIfNeeded,
    appendTranscript,
    persistCreatePlan,
    persistDraftActionFlags,
    persistCreateHint,
    replaceTranscript,
    applyToolEndTranscript,
    persistMessageAction,
    persistNameViaChain,
    persistIconViaChain,
    persistThemeViaChain,
    persistTranscriptMessages,
  } = useStudioPersist({
    app,
    onAppChange,
    pendingCreate,
    onPendingCreateCommitStart,
    onPendingCreateCommitted,
    onAppsRefresh,
    createDraftRef,
  })
  Object.assign(studioBag, {
    lastPersistedDraftRef,
    lastPersistedFilesRef,
    lastCodePersistRef,
    createSaveBusy,
    createSaveFailed,
    appRef,
    liveCreatePlanRef,
    persistChain,
    dismissPendingAskRef,
    nameDraftRef,
    setNameDraftRef,
    ideaActionCatalogRef,
    committedRef,
    persist,
    persistLauncherReveal,
    saveCreateDiscussion,
    commitPendingIfNeeded,
    appendTranscript,
    persistCreatePlan,
    persistDraftActionFlags,
    persistCreateHint,
    replaceTranscript,
    applyToolEndTranscript,
    persistMessageAction,
    persistNameViaChain,
    persistIconViaChain,
    persistThemeViaChain,
    persistTranscriptMessages,
  })

  const createDraftAppIdRef = useRef(app.id)
  Object.assign(studioBag, { createDraftAppIdRef })
  const typedBriefRef = useRef('')
  Object.assign(studioBag, { typedBriefRef })
  const __useStudioCreatePageState = useStudioCreatePageState(studioBag)
  Object.assign(studioBag, __useStudioCreatePageState)
  syncCreateDraftOnAppIdChange(studioBag)
  const __useStudioDraftPatch = useStudioDraftPatch(studioBag)
  Object.assign(studioBag, __useStudioDraftPatch)
  const {
    grantPrompt,
    setGrantPrompt,
    grantTarget,
    setGrantTarget,
    hostReady,
    setHostReady,
    portPicker,
    setPortPicker,
  } = useStudioAuthState()
  Object.assign(studioBag, {
    grantPrompt,
    setGrantPrompt,
    grantTarget,
    setGrantTarget,
    hostReady,
    setHostReady,
    portPicker,
    setPortPicker,
  })
  const [nameDraft, setNameDraft] = useState(app.name)
  Object.assign(studioBag, { nameDraft, setNameDraft })
  nameDraftRef.current = nameDraft
  setNameDraftRef.current = setNameDraft
  const [selectedCreateMsgId, setSelectedCreateMsgId] = useState<string | null>(
    null,
  )
  Object.assign(studioBag, { selectedCreateMsgId, setSelectedCreateMsgId })
  const selectedCreateMsgIdRef = useRef(selectedCreateMsgId)
  Object.assign(studioBag, { selectedCreateMsgIdRef })
  selectedCreateMsgIdRef.current = selectedCreateMsgId
  const __useStudioIdeaScopeState = useStudioIdeaScopeState(studioBag)
  Object.assign(studioBag, __useStudioIdeaScopeState)
  const previewStack = useSyncExternalStore(
    subscribeCreatePreviewMode,
    readCreatePreviewMode,
    readCreatePreviewMode,
  )
  Object.assign(studioBag, { previewStack })
  const lookKind = useSyncExternalStore(
    subscribeCreateLook,
    readCreateLook,
    readCreateLook,
  )
  Object.assign(studioBag, { lookKind })
  const overlayAppIdRef = useRef(app.id)
  Object.assign(studioBag, { overlayAppIdRef })
  useStudioPreviewOverlayReset(studioBag)
  const __useStudioDockState = useStudioDockState(studioBag)
  Object.assign(studioBag, __useStudioDockState)
  const { setTechnicalChat, technicalChat } = __useStudioDockState
  const [messageDetail, setMessageDetail] = useState<MessageDetail | null>(null)
  Object.assign(studioBag, { messageDetail, setMessageDetail })
  const [newChatConfirmOpen, setNewChatConfirmOpen] = useState(false)
  Object.assign(studioBag, { newChatConfirmOpen, setNewChatConfirmOpen })
  const [diagnosticOpen, setDiagnosticOpen] = useState(false)
  Object.assign(studioBag, { diagnosticOpen, setDiagnosticOpen })
  const [repairOpen, setRepairOpen] = useState(false)
  Object.assign(studioBag, { repairOpen, setRepairOpen })
  const [repairHint, setRepairHint] = useState('')
  Object.assign(studioBag, { repairHint, setRepairHint })
  const __useStudioRestoreState = useStudioRestoreState(studioBag)
  Object.assign(studioBag, __useStudioRestoreState)
  const [packTarget, setPackTarget] = useState<PocketApp | null>(null)
  Object.assign(studioBag, { packTarget, setPackTarget })
  const [capsOpen, setCapsOpen] = useState(false)
  Object.assign(studioBag, { capsOpen, setCapsOpen })
  const [appAccessPrompt, setAppAccessPrompt] = useState<{
    targetAppId: string
    targetName: string
    scope?: 'invoke' | 'summarize_code'
  } | null>(null)
  Object.assign(studioBag, { appAccessPrompt, setAppAccessPrompt })
  const {
    effortPreference,
    setEffortPreference,
    effortPreferenceRef,
    allowHeavyProjects,
    setAllowHeavyProjects,
    surfaceAllow,
  } = useStudioModelState()
  Object.assign(studioBag, {
    effortPreference,
    setEffortPreference,
    effortPreferenceRef,
    allowHeavyProjects,
    setAllowHeavyProjects,
    surfaceAllow,
  })
  const topicGuide = useMemo(
    () => ({ allowHeavy: allowHeavyProjects, ...surfaceAllow }),
    [allowHeavyProjects, surfaceAllow],
  )
  Object.assign(studioBag, { topicGuide })
  const __useStudioIdeaScopeCollapse = useStudioIdeaScopeCollapse(studioBag)
  Object.assign(studioBag, __useStudioIdeaScopeCollapse)
  const __useStudioIdeaScopeQuota = useStudioIdeaScopeQuota(studioBag)
  Object.assign(studioBag, __useStudioIdeaScopeQuota)
  const [renameOpen, setRenameOpen] = useState(false)
  Object.assign(studioBag, { renameOpen, setRenameOpen })
  const __useStudioHomeHint = useStudioHomeHint(studioBag)
  Object.assign(studioBag, __useStudioHomeHint)
  const __useStudioSessionChrome = useStudioSessionChrome(studioBag)
  Object.assign(studioBag, __useStudioSessionChrome)
  const { features, setActiveEffortTier } = __useStudioSessionChrome

  const {
    panelRef,
    chatOpen,
    showCompact,
    panelOpen,
    dockInset,
    setDockInset,
    chatOpenRef,
    panelStateRef,
    userPinnedChatRef,
    setPanelState,
    shrinkPanelToHud,
    openAskPanel,
    stowCurrentPanel,
    expandPanelToChat,
    enterChatPanel,
  } = useStudioPanel({
    app,
    sessionActive,
    initialOpenChat,
    initialIntent,
    technicalChat,
    setTechnicalChat,
    messageDetail,
    diagnosticOpen,
    repairOpen,
    newChatConfirmOpen,
  })
  Object.assign(studioBag, {
    panelRef,
    chatOpen,
    showCompact,
    panelOpen,
    dockInset,
    setDockInset,
    chatOpenRef,
    panelStateRef,
    userPinnedChatRef,
    setPanelState,
    shrinkPanelToHud,
    openAskPanel,
    stowCurrentPanel,
    expandPanelToChat,
    enterChatPanel,
  })

  const __useStudioHostEffects = useStudioHostEffects(studioBag)
  Object.assign(studioBag, __useStudioHostEffects)

  const __useStudioPersistWatchers = useStudioPersistWatchers(studioBag)
  Object.assign(studioBag, __useStudioPersistWatchers)

  const { pluginHost } = useStudioPluginHostRefs(studioBag)

  const __run = useRun(useStudioRunInput(studioBag))
  Object.assign(studioBag, __run)
  const { busy, dismissPendingAsk, send, setActiveEstTurns } = __run
  Object.assign(studioBag, { dismissPendingAsk })
  useStudioPluginHostAfterRun(studioBag)

  const __useStudioAskHandlers = useStudioAskHandlers(studioBag)
  Object.assign(studioBag, __useStudioAskHandlers)

  useEffect(() => {
    if (!draft.trim()) setPromptFilledHint(false)
  }, [draft])

  const __useStudioIdeaScopeActions = useStudioIdeaScopeActions(studioBag)
  Object.assign(studioBag, __useStudioIdeaScopeActions)
  const { showCreateSheet } = __useStudioIdeaScopeActions

  const __useStudioCreateImIntent = useStudioCreateImIntent(studioBag)
  Object.assign(studioBag, __useStudioCreateImIntent)

  const __useStudioIdeaScopePicks = useStudioIdeaScopePicks(studioBag)
  Object.assign(studioBag, __useStudioIdeaScopePicks)

  const __useStudioIdeaScopeSend = useStudioIdeaScopeSend(studioBag)
  Object.assign(studioBag, __useStudioIdeaScopeSend)

  const __useStudioIdeaScopeSendBar = useStudioIdeaScopeSendBar(studioBag)
  Object.assign(studioBag, __useStudioIdeaScopeSendBar)

  const __useStudioChatActions = useStudioChatActions(studioBag)
  Object.assign(studioBag, __useStudioChatActions)

  useStudioModelDevPrefs({
    setEffortPreference,
    setActiveEffortTier,
    setActiveEstTurns,
    setAllowHeavyProjects,
  })

  const __useStudioRestoreActions = useStudioRestoreActions(studioBag)
  Object.assign(studioBag, __useStudioRestoreActions)

  const __useStudioDockChrome = useStudioDockChrome(studioBag)
  Object.assign(studioBag, __useStudioDockChrome)

  const __useStudioPreview = useStudioPreview(studioBag)
  Object.assign(studioBag, __useStudioPreview)
  const { previewMap } = __useStudioPreview

  useStudioAuthEffects({
    app,
    sessionActive,
    features,
    tr,
    setError,
    previewStack,
    previewMap,
    setGrantPrompt,
    setGrantTarget,
    setHostReady,
  })

  const { plusProviders, plusSecondaryItems, studioTextTier, studioModelTick } =
    useStudioModelPicker({
      app,
      settings,
      features,
      tr,
      busy,
      effortPreference,
      persist,
      setError,
      onGoSettings,
      packApkReady,
      setNewChatConfirmOpen,
      setPackTarget,
    })
  Object.assign(studioBag, { plusProviders, plusSecondaryItems, studioTextTier, studioModelTick })

  const emptyFirstCreate =
    features.showCreateGuide && isEmptyStarterApp(app.files)
  const __useStudioCreatePointsGate = useStudioCreatePointsGate({
    settings,
    app,
    onGoSettings,
    emptyFirstCreate,
  })
  Object.assign(studioBag, __useStudioCreatePointsGate)

  useStudioComposerShared(studioBag)

  const __useStudioHud = useStudioHud(studioBag)
  Object.assign(studioBag, __useStudioHud)
  const __useStudioDockSpeech = useStudioDockSpeech(studioBag)
  Object.assign(studioBag, __useStudioDockSpeech)

  const __useStudioHomeOffer = useStudioHomeOffer(studioBag)
  Object.assign(studioBag, __useStudioHomeOffer)

  const __useStudioDockPublish = useStudioDockPublish(studioBag)
  Object.assign(studioBag, __useStudioDockPublish)
  const __useStudioCreateNav = useStudioCreateNav(studioBag)
  Object.assign(studioBag, __useStudioCreateNav)
  const { dockOpen, applyCreatePage } = __useStudioCreateNav

  const __useCompanionShowcase = useCompanionShowcase({
    createPage: studioBag.createPage as 'process' | 'idea' | 'plan' | 'preview',
    plan: app.createPlan,
    previewReady: studioBag.occupancy === 'preview',
    onClosePage: () => applyCreatePage('process'),
    onOpenPage: (page) => applyCreatePage(page),
  })
  Object.assign(studioBag, __useCompanionShowcase)

  useStudioPluginHostWire(studioBag)

  const __useStudioPlanFloors = useStudioPlanFloors(studioBag)
  Object.assign(studioBag, __useStudioPlanFloors)
  useStudioPluginFloorsTick(studioBag)

  return (
    <StudioViewStage
      studioBag={studioBag}
      pluginHost={pluginHost}
      showCreateSheet={showCreateSheet}
      previewStack={previewStack}
      dockOpen={dockOpen}
      dockInset={dockInset}
      captureImage={captureImage}
      setCaptureImage={setCaptureImage}
      busy={busy}
      setError={setError}
      send={send}
      app={app}
      tr={tr}
    />
  )
}
