import { requestOpenAppReport } from '../../../lib/diagnostics/appReport.ts'
import { catalogTailMessage } from '../../../lib/library/conversationMeta.ts'
import { formatSessionUsageLine } from '../../../lib/llm/cost.ts'
import {
  createMakePhase,
  hasUsableCreatePlan,
} from '../../../lib/studio/createPlan.ts'
import { loadCreatePlanAutoMakePref } from '../../../lib/studio/createPlanAutoMake.ts'
import {
  isCreateDraftDirty,
  isCreateSaveNameDirty,
  shouldWriteCreatePersist,
} from '../../../lib/studio/createSave.ts'
import { createPageShowsComposer } from '../../../lib/studio/createSurfaces.ts'
import { latestOpenPrompt } from '../../../lib/studio/transcriptPrompts'
import {
  StudioAskHud,
  StudioHomeOfferRow,
} from '../StudioAskHud'
import { StudioCreateSheet } from '../StudioCreateSheet'
import { StudioImTranscript } from '../StudioImTranscript'
import { StudioMessageActionRow } from '../StudioMessageActionRow'
import { CreatePlanAutoMakePrefModal } from '../createPlanFootSlot.tsx'

export function StudioCreateSheetBlock({ model }: { model: Record<string, any> }) {
  const {
    app,
    appRef,
    askPlacement,
    autoMakeBanner,
    keepForegroundBanner,
    keepAliveActive,
    autoMakePrefOpen,
    autofixNote,
    dismissAutofixNote,
    awaitingUser,
    busy,
    chatEndRef,
    composerShared,
    createPointsGateNotice,
    createComposerOpen,
    createDraftRef,
    createImActionBar,
    createImWorking,
    createModeRunEnabled,
    createPage,
    createPrefsRememberUi,
    createSaveStatus,
    emptyCreatePicker,
    features,
    foldRevealIntoConfirm,
    footConfirmSurface,
    handleAnswerAsk,
    handleDismissAsk,
    handlePromptAction,
    homeActions,
    hudAsk,
    iterateScope,
    lastPersistedDraftRef,
    liveAsk,
    lookButton,
    nameDraftRef,
    occupancy,
    onBack,
    openCreateRun,
    overlayInspectComposer,
    pinHomeBusy,
    planFloor,
    previewCoversList,
    previewStack,
    progressGate,
    progressGateBar,
    restoreNote,
    saveCreateDiscussion,
    selectedCreateMsgId,
    setAutoMakeBanner,
    setKeepForegroundBanner,
    setAutoMakePrefOpen,
    setCreateComposerMode,
    setCreateComposerOpen,
    setNameDraft,
    setRenameOpen,
    setRestoreNote,
    setSelectedCreateMsgId,
    settings,
    showCreateSheet,
    sendCreateNextStep,
    showSessionUsage,
    tr,
  } = model
  const createAskHud = hudAsk ? (
    <StudioAskHud
      hudAsk={hudAsk}
      busy={busy}
      awaitingUser={awaitingUser}
      remember={createPrefsRememberUi}
      onAnswerAsk={(opt, chipId) => void handleAnswerAsk(opt, chipId)}
      onReport={() => requestOpenAppReport({ app, surface: 'studio' })}
      onDismissAsk={() => void handleDismissAsk()}
      homeActions={previewCoversList ? undefined : homeActions}
    />
  ) : null
  const createOpenPrompt = previewCoversList
    ? (() => {
        const prompt = latestOpenPrompt(app.messages)
        // The foot row carries buttons only; prompts whose meaning lives in the
        // body (tip) stay in the transcript.
        return prompt?.promptPurpose === 'pin' || prompt?.promptPurpose === 'tip'
          ? null
          : prompt
      })()
    : null
  return (
    <>
      {showCreateSheet ? (
        <StudioCreateSheet
          app={app}
          keepPlanFoot={
            createMakePhase({ files: app.files, plan: app.createPlan }) ===
            'making'
          }
          chromeHidden={previewStack === 'fullscreen'}
          onRename={() => {
            setNameDraft(appRef.current.name)
            setRenameOpen(true)
          }}
          onBack={() => {
            void (async () => {
              const dirty =
                isCreateDraftDirty(
                  createDraftRef.current,
                  lastPersistedDraftRef.current,
                ) ||
                isCreateSaveNameDirty(
                  appRef.current.name,
                  nameDraftRef.current,
                )
              if (
                dirty &&
                shouldWriteCreatePersist({
                  createPending: appRef.current.createPending,
                  messages: appRef.current.messages,
                })
              ) {
                try {
                  await saveCreateDiscussion()
                } catch {
                  return
                }
              }
              onBack()
            })()
          }}
          saveStatus={createSaveStatus}
          savedAt={app.updatedAt}
          onSave={() => {
            void saveCreateDiscussion()
          }}
          onCollapse={createModeRunEnabled ? openCreateRun : undefined}
          restoreNote={restoreNote}
          onDismissRestoreNote={() => setRestoreNote('')}
          lookButton={lookButton}
          planFloor={planFloor}
          createPage={createPage}
          occupancy={occupancy}
          hasPlan={Boolean(
            features.showCreateGuide && hasUsableCreatePlan(app.createPlan),
          )}
          chatBusy={createImWorking}
          autoMakeBanner={
            autoMakeBanner &&
            footConfirmSurface.kind === 'none' &&
            progressGate.kind === 'none' &&
            !(hudAsk && askPlacement === 'foot') &&
            !homeActions &&
            !createOpenPrompt
          }
          keepForegroundBanner={
            !autoMakeBanner &&
            keepForegroundBanner &&
            footConfirmSurface.kind === 'none' &&
            progressGate.kind === 'none' &&
            !(hudAsk && askPlacement === 'foot') &&
            !homeActions &&
            !createOpenPrompt
          }
          keepAliveActive={Boolean(keepAliveActive)}
          onEditAutoMakePref={() => setAutoMakePrefOpen(true)}
          onDismissAutoMakeBanner={() => setAutoMakeBanner(false)}
          onDismissKeepForegroundBanner={() => setKeepForegroundBanner(false)}
          emptyCreatePicker={emptyCreatePicker}
          autofixNote={autofixNote}
          onDismissAutofixNote={dismissAutofixNote}
          sessionUsageLine={
            showSessionUsage && app.sessionUsage
              ? formatSessionUsageLine(app.sessionUsage, {
                  trackCostCny: settings.trackCostCny !== false,
                })
              : undefined
          }
          continueBar={progressGateBar}
          askPanel={
            askPlacement === 'body' && footConfirmSurface.kind !== 'llm-ask'
              ? createAskHud
              : null
          }
          footAskPanel={
            <>
              {askPlacement === 'foot' &&
              footConfirmSurface.kind !== 'llm-ask'
                ? createAskHud
                : null}
              {!askPlacement && homeActions && !previewCoversList ? (
                <StudioHomeOfferRow homeActions={homeActions} />
              ) : null}
              {createOpenPrompt ? (
                <StudioMessageActionRow
                  message={createOpenPrompt}
                  liveAskId={null}
                  busy={busy}
                  pinBusy={pinHomeBusy}
                  onAnswerAsk={(opt, chipId) =>
                    void handleAnswerAsk(opt, chipId)
                  }
                  onReport={() =>
                    requestOpenAppReport({ app, surface: 'studio' })
                  }
                  onDismissAsk={() => void handleDismissAsk()}
                  onPromptAction={(message, actionId) =>
                    void handlePromptAction(message, actionId)
                  }
                />
              ) : null}
            </>
          }
          actionBar={createImActionBar}
          hideComposer={
            !createPageShowsComposer({
              page: createPage,
              opened:
                createComposerOpen ||
                awaitingUser,
            })
          }
          onRevealComposer={
            (createPage === 'plan' || createPage === 'preview') &&
            !iterateScope &&
            !foldRevealIntoConfirm
              ? () => {
                  setCreateComposerMode('chat')
                  setCreateComposerOpen(true)
                }
              : undefined
          }
          revealComposerLabel={
            (createPage === 'plan' || createPage === 'preview') &&
            !iterateScope &&
            !foldRevealIntoConfirm
              ? tr('studio.createIm.extraNotes')
              : undefined
          }
          composerShared={composerShared}
          createPointsGateNotice={createPointsGateNotice}
          composerVariant={awaitingUser ? 'ask' : 'full'}
          composerPortalAppId={overlayInspectComposer ? app.id : null}
        >
          <StudioImTranscript
            messages={app.messages}
            historyApp={app}
            catalogTail={
              app.messages.length === 0
                ? catalogTailMessage(app.conversation)
                : null
            }
            createPlan={app.createPlan}
            busy={createImWorking}
            awaitingUser={awaitingUser}
            stopped={
              app.sessionDiagnostics?.stop?.reason === 'aborted' ||
              app.sessionDiagnostics?.stop?.reason === 'incomplete'
            }
            failed={app.sessionDiagnostics?.stop?.reason === 'error'}
            selectedId={selectedCreateMsgId}
            onSelect={(m) =>
              setSelectedCreateMsgId((id) => (id === m.id ? null : m.id))
            }
            endRef={chatEndRef}
            footHostedPromptId={createOpenPrompt?.id ?? null}
            hasLiveAsk={Boolean(liveAsk?.question || app.pendingAsk?.question)}
            onAnswerAsk={(opt, chipId) => void handleAnswerAsk(opt, chipId)}
            onSendUserText={(text, directionOffer) => sendCreateNextStep(text, directionOffer)}
            onReport={() => requestOpenAppReport({ app, surface: 'studio' })}
            onSendErrorDetail={({ soft, detail }) =>
              requestOpenAppReport({
                app,
                surface: 'studio',
                draft: { intent: 'trace', message: soft, detail },
              })
            }
            onDismissAsk={() => void handleDismissAsk()}
            onPromptAction={(message, actionId) =>
              void handlePromptAction(message, actionId)
            }
            pinBusy={pinHomeBusy}
          />
        </StudioCreateSheet>
      ) : null}
      <CreatePlanAutoMakePrefModal
        open={autoMakePrefOpen}
        onClose={() => {
          setAutoMakePrefOpen(false)
          if (loadCreatePlanAutoMakePref().mode !== 'auto') {
            setAutoMakeBanner(false)
          }
        }}
      />
    </>
  )
}
