import { rememberTypedCreateBrief } from '../../../lib/studio/createImTurns.ts'
import type { StudioComposerShared } from '../studioModifyTypes'

export function useStudioComposerShared(studioBag: Record<string, any>) {
  const {
    appRef,
    composerDraftRef,
    composerError,
    composerPlaceholder,
    createImWorking,
    createPlanQuote,
    createSendGateBlocked,
    draft,
    draftImages,
    liveAsk,
    app,
    onGoSettings,
    ondeviceAsrReady,
    persistCreateHint,
    plusProviders,
    plusSecondaryItems,
    recognizeWav,
    sendCreateComposer,
    setComposerError,
    setCreatePlanQuote,
    setDraft,
    setDraftImages,
    setVoiceMode,
    stopRun,
    typedBriefRef,
    voiceAvailable,
    voiceMode,
    focusComposer,
  } = studioBag

  const composerShared: StudioComposerShared = {
    draft,
    onDraftChange: (value) => {
      composerDraftRef.current = value
      setDraft(value)
      const brief = value.trim()
      if (!brief) return
      typedBriefRef.current = brief
      rememberTypedCreateBrief(appRef.current.id, brief)
    },
    draftImages,
    onDraftImagesChange: setDraftImages,
    composerError,
    onComposerError: setComposerError,
    busy: createImWorking,
    placeholder: composerPlaceholder,
    voiceAvailable,
    voiceMode,
    onVoiceModeChange: setVoiceMode,
    recognizeWav,
    ondeviceAsrRecognize: ondeviceAsrReady,
    onOpenSpeechSettings: () => onGoSettings('speech'),
    onCapabilityHint: persistCreateHint,
    onFocus: focusComposer,
    onSend: () => {
      if (createSendGateBlocked) return
      sendCreateComposer()
    },
    sendGateBlocked: createSendGateBlocked,
    onStop: () => {
      stopRun()
    },
    hasLiveAsk: Boolean(liveAsk?.question || app.pendingAsk?.question),
    plusProviders,
    plusSecondaryItems,
    quote: createPlanQuote,
    onClearQuote: () => setCreatePlanQuote(null),
  }
  Object.assign(studioBag, { composerShared })
  return { composerShared }
}