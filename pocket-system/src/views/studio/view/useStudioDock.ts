import {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback,
  useSyncExternalStore,
} from 'react'
import { continueHintKey } from '../../../lib/agent/continueResume'
import { hasWorkspaceEntryFile } from '../../../lib/agent/tools/firstWriteReveal.ts'
import { requestOpenAppReport } from '../../../lib/diagnostics/appReport.ts'
import { isHomeApp } from '../../../lib/homes'
import { isStudioCreateInProgress } from '../../../lib/lazyCreate'
import { isTechnicalChatEnabled } from '../../../lib/llm/technicalChatDisplay.ts'
import {
  type PreviewAttentionMode,
  subscribeOverlayPreviewRequested,
  isOverlayPreviewRequested,
  shouldPortalParkedPreview,
  setOverlayPreviewRequested,
} from '../../../lib/studio/previewFloat.ts'
import {
  publishStudioSession,
  registerStudioSessionActions,
  clearStudioSessionIf,
} from '../../../lib/studio/session'
import {
  type BubbleSnoozeState,
  shouldOfferParkedDoneSpeech,
  shouldOfferParkedUseButton,
  resolveParkedSpeech,
  latestAssistantReply,
  bubbleSessionToken,
  bubbleSignature,
  applyBubbleSnooze,
  isBubbleSnoozed,
  shouldLiftOnceSnooze,
  type BubbleSnoozeId,
} from '../../../lib/studio/speechBubble'
import { softProgressPercent } from '../../../lib/studioWaitProgress'

export function useStudioDockState(studioBag: Record<string, any>) {
  void studioBag
  const [previewAttention, setPreviewAttention] =
    useState<PreviewAttentionMode>('collapsed')
  const [technicalChat, setTechnicalChat] = useState(() =>
    isTechnicalChatEnabled(),
  )
  const simpleMode = !technicalChat
  const [bubbleSnooze, setBubbleSnooze] = useState<BubbleSnoozeState>({
    id: 'none',
  })
  const [snoozeNow, setSnoozeNow] = useState(() => Date.now())
  useEffect(() => {
    if (bubbleSnooze.id !== 'until') return
    const wait = Math.max(0, bubbleSnooze.at - Date.now())
    const timer = window.setTimeout(() => setSnoozeNow(Date.now()), wait + 16)
    return () => window.clearTimeout(timer)
  }, [bubbleSnooze])
  return {
    previewAttention,
    setPreviewAttention,
    technicalChat,
    setTechnicalChat,
    simpleMode,
    bubbleSnooze,
    setBubbleSnooze,
    snoozeNow,
    setSnoozeNow,
  }
}

export function useStudioDockChrome(studioBag: Record<string, any>) {
  const {
    busy,
    chatOpen,
    panelOpen,
    panelRef,
    setDismissBusyNote,
    setDockInset,
    showCompact,
    stowCurrentPanel,
    tr,
  } = studioBag
  useLayoutEffect(() => {
    if (!panelOpen) {
      setDockInset(0)
      return
    }
    const el = panelRef.current
    if (!el) return
    const update = () => setDockInset(el.offsetHeight)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [panelOpen, chatOpen, showCompact, busy])

  const closeStatusHud = () => {
    if (busy) {
      setDismissBusyNote(tr('studio.hud.dismissedWhileBusy'))
    } else {
      setDismissBusyNote('')
    }
    stowCurrentPanel(true)
  }
  return { closeStatusHud }
}

export function useStudioDockSpeech(studioBag: Record<string, any>) {
  const {
    app,
    awaitingUser,
    bubbleSnooze,
    busy,
    clearBubbleDismissSnooze,
    emptyStarterPreview,
    hudAsk,
    hudBusyStatusText,
    hudPlainState,
    pendingCreate,
    previewAttention,
    sessionActive,
    setBubbleSnooze,
    snoozeNow,
    tr,
    surfaceFinishBlocked,
  } = studioBag
  const parkedDone =
    !surfaceFinishBlocked &&
    shouldOfferParkedDoneSpeech({
      sessionActive,
      busy,
      awaitingUser,
      pendingContinue: Boolean(app.pendingContinue),
      stopReason: app.sessionDiagnostics?.stop?.reason ?? null,
      hasEntryFile: hasWorkspaceEntryFile(app.files, app.entry),
    })
  const parkedUse = shouldOfferParkedUseButton({
    offerDoneSpeech: parkedDone,
    isPendingCreate: isStudioCreateInProgress({
      pendingCreate,
      createPending: app.createPending,
    }),
    isHomeApp: isHomeApp(app),
    hasEntryFile: hasWorkspaceEntryFile(app.files, app.entry),
  })
  const parkedSpeech = useMemo(
    () =>
      resolveParkedSpeech({
        awaitingUser,
        askText: hudAsk?.question,
        pendingContinue: Boolean(app.pendingContinue),
        continueText: app.pendingContinue
          ? tr(continueHintKey(app.pendingContinue.reason))
          : tr('studio.continue.hint'),
        busy,
        statusText: hudPlainState === 'idle' ? '' : hudBusyStatusText,
        parkedDone,
        replyText: parkedDone
          ? latestAssistantReply(app.messages) ||
            tr('studio.endCheck.completeFallback')
          : undefined,
      }),
    [
      app.messages,
      app.pendingContinue,
      awaitingUser,
      busy,
      hudAsk?.question,
      hudBusyStatusText,
      hudPlainState,
      parkedDone,
      tr,
    ],
  )
  const sessionToken = bubbleSessionToken(app.id, app.messages[0]?.createdAt)
  const speechSignature = parkedSpeech ? bubbleSignature(parkedSpeech) : ''
  const snoozeParkedSpeech = useCallback(
    (id: BubbleSnoozeId) => {
      if (!parkedSpeech) return
      setBubbleSnooze(
        applyBubbleSnooze(id, Date.now(), sessionToken, speechSignature),
      )
    },
    [parkedSpeech, sessionToken, speechSignature],
  )
  const speechMuted = Boolean(
    parkedSpeech &&
      isBubbleSnoozed(bubbleSnooze, snoozeNow, sessionToken, speechSignature),
  )
  const bubbleOpenForHost = Boolean(
    parkedSpeech &&
      !speechMuted &&
      (awaitingUser || Boolean(app.pendingContinue) || parkedDone),
  )
  const overlayRequested = useSyncExternalStore(
    subscribeOverlayPreviewRequested,
    () => isOverlayPreviewRequested(app.id),
    () => isOverlayPreviewRequested(app.id),
  )
  const overlayPreview = shouldPortalParkedPreview({
    sessionActive,
    empty: emptyStarterPreview,
    requested: overlayRequested,
  })
  const overlayInspectComposer =
    overlayPreview && previewAttention === 'inspect'

  useEffect(() => {
    if (sessionActive) setOverlayPreviewRequested(app.id, false)
  }, [app.id, sessionActive])

  useEffect(() => {
    if (shouldLiftOnceSnooze(bubbleSnooze, parkedSpeech)) {
      clearBubbleDismissSnooze()
    }
  }, [bubbleSnooze, clearBubbleDismissSnooze, parkedSpeech])
  return {
    parkedDone,
    parkedUse,
    parkedSpeech,
    sessionToken,
    speechSignature,
    snoozeParkedSpeech,
    speechMuted,
    bubbleOpenForHost,
    overlayRequested,
    overlayPreview,
    overlayInspectComposer,
  }
}

export function useStudioDockPublish(studioBag: Record<string, any>) {
  const {
    app,
    awaitingUser,
    bubbleOpenForHost,
    busy,
    continueRun,
    focusAskComposer,
    handleAnswerAsk,
    handleDismissAsk,
    handleDismissContinue,
    homeActions,
    hudAsk,
    hudPhase,
    onUseApp,
    parkedSpeech,
    parkedUse,
    persistLauncherReveal,
    pinHomeBusy,
    readyHomeFlags,
    setBubbleSnooze,
    snoozeParkedSpeech,
    softProgress,
    speechMuted,
  } = studioBag
  useEffect(() => {
    publishStudioSession(app.id, {
      appId: app.id,
      appName: app.name,
      busy,
      awaitingUser,
      pendingContinue: Boolean(app.pendingContinue),
      hudPhase,
      softProgress,
      speech: parkedSpeech,
      speechAsk: hudAsk,
      bubbleOpen: bubbleOpenForHost,
      speechMuted,
      speechProgress: busy ? softProgressPercent(softProgress) : undefined,
      offerUse: parkedUse,
      homeOffer: readyHomeFlags
        ? {
            add: readyHomeFlags.add,
            pack: readyHomeFlags.pack,
            pinBusy: pinHomeBusy,
          }
        : null,
    })
  }, [
    app.id,
    app.name,
    app.pendingContinue,
    awaitingUser,
    bubbleOpenForHost,
    busy,
    hudAsk,
    hudPhase,
    parkedSpeech,
    parkedUse,
    pinHomeBusy,
    readyHomeFlags,
    softProgress,
    speechMuted,
  ])

  useEffect(() => {
    registerStudioSessionActions(app.id, {
      onAnswerAsk: (opt, chipId) => void handleAnswerAsk(opt, chipId),
      onReport: () => requestOpenAppReport({ app, surface: 'studio' }),
      onDismissAsk: () => void handleDismissAsk(),
      onContinue: () => void continueRun(),
      onDismissContinue: () => void handleDismissContinue(),
      onUse:
        parkedUse && onUseApp
          ? () => {
              void persistLauncherReveal().then(() => onUseApp(app.id))
            }
          : undefined,
      focusAskComposer,
      onSpeechSnooze: snoozeParkedSpeech,
      onSpeechReopen: () => setBubbleSnooze({ id: 'none' }),
      onHomeAdd: homeActions?.onAdd,
      onHomePack: homeActions?.onPack,
      onHomeLater: homeActions?.onLater,
    })
  }, [
    app,
    continueRun,
    focusAskComposer,
    handleAnswerAsk,
    handleDismissAsk,
    handleDismissContinue,
    homeActions,
    onUseApp,
    parkedUse,
    persistLauncherReveal,
    snoozeParkedSpeech,
  ])

  useEffect(() => () => clearStudioSessionIf(app.id), [app.id])
  return {}
}
