import { requestOpenAppReport } from '../../../lib/diagnostics/appReport.ts'
import { StudioModifyPanel } from '../StudioModifyPanel'

export function StudioSessionDock({ model }: { model: Record<string, any> }) {
  const {
    app,
    autofixNote,
    dismissAutofixNote,
    awaitingUser,
    bgTipVisible,
    busy,
    chatEndRef,
    chatOpen,
    closeStatusHud,
    composerInputRef,
    composerShared,
    continueRun,
    createGuidePhase,
    createImActionBar,
    createPrefsRememberUi,
    dockOpen,
    draft,
    draftImages,
    emptyCreatePicker,
    expandPanelToChat,
    handleAnswerAsk,
    handleDismissAsk,
    handleDismissContinue,
    handlePromptAction,
    homeActions,
    hudAsk,
    hudPhase,
    hudWorkerKind,
    keepAliveActive,
    liveTokPerSec,
    modifyCardRef,
    onBack,
    openMessageDetail,
    panelRef,
    pinHomeBusy,
    promptFilledHint,
    send,
    sendCreateComposer,
    sendCreateNextStep,
    setBgTipVisible,
    setNewChatConfirmOpen,
    settings,
    showCompact,
    showCreateSheet,
    showSessionUsage,
    shrinkPanelToHud,
    simpleMode,
    softProgress,
    stowCurrentPanel,
    technicalChat,
    waitElapsedMs,
    waitEtaLabel,
  } = model
  return (
    <>
        {dockOpen ? (
          <>
            <StudioModifyPanel
              chrome={{
                panelRef,
                chatOpen,
                simpleMode,
                showCompact,
                busy,
                forceSheet: false,
                onLeaveStudio: onBack,
              }}
              hud={{
                app,
                settings,
                workerKind: hudWorkerKind,
                awaitingUser,
                hudAsk,
                remember: createPrefsRememberUi,
                technicalChat,
                hudPhase,
                softProgress,
                waitElapsedMs,
                liveTokPerSec,
                waitEtaLabel,
                keepAliveActive,
                bgTipVisible,
              }}
              chat={{
                autofixNote,
                emptyCreatePicker,
                createGuidePhase,
                promptFilledHint,
                draft,
                draftImageCount: draftImages.length,
                showSessionUsage,
                composerShared,
                actionBar: showCreateSheet ? createImActionBar : undefined,
                composerInputRef,
                modifyCardRef,
                chatEndRef,
              }}
              actions={{
                onNewChat: () => setNewChatConfirmOpen(true),
                onShrink: shrinkPanelToHud,
                onStow: () => stowCurrentPanel(true),
                onExpandChat: expandPanelToChat,
                onCloseHud: closeStatusHud,
                onSend: () => {
                  sendCreateComposer()
                },
                onSendUserText: (text, directionOffer) => {
                  if (directionOffer?.trim()) {
                    sendCreateNextStep(text, directionOffer)
                    return
                  }
                  void send({ text, skipCustomWrap: true })
                },
                onAnswerAsk: (opt, chipId) => void handleAnswerAsk(opt, chipId),
                onReport: () => requestOpenAppReport({ app, surface: 'studio' }),
                onSendErrorDetail: ({ soft, detail }) =>
                  requestOpenAppReport({
                    app,
                    surface: 'studio',
                    draft: { intent: 'trace', message: soft, detail },
                  }),
                onDismissAsk: () => void handleDismissAsk(),
                onPromptAction: (message, actionId) =>
                  void handlePromptAction(message, actionId),
                pinBusy: pinHomeBusy,
                onContinue: () => void continueRun(),
                onDismissContinue: () => void handleDismissContinue(),
                onDismissAutofixNote: dismissAutofixNote,
                onOpenMessageDetail: openMessageDetail,
                onDismissBgTip: () => setBgTipVisible(false),
                homeActions,
              }}
            />
          </>
        ) : null}
    </>
  )
}
