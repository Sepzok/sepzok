import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { StudioComposer } from '../../components/StudioComposer'
import { useT } from '../../lib/i18n/react'
import { filterSimpleTranscript } from '../../lib/chatSimpleTranscript'
import { groupChatMessages } from '../../lib/chatMessageGroups'
import { formatSessionUsageLine } from '../../lib/llm/cost.ts'
import {
  hudBusyMainKey,
  hudWorkerKey,
  lastWritePathFromMessages,
  resolveHudJobLane,
  resolveHudPlainState,
} from '../../lib/studioHudPlain'
import { softProgressPercent } from '../../lib/studioWaitProgress'
import { StudioAskHud } from './StudioAskHud'
import { StudioCompactHud } from './StudioCompactHud'
import { resolveStudioProgressGate } from '../../lib/studio/progressGate.ts'
import { StudioProgressGateBar } from './StudioProgressGateBar'
import { StudioModifyPanelHead } from './StudioModifyPanelHead'
import { scrollChatToLatest } from './scrollChatToLatest'
import { StudioSimpleChat } from './StudioSimpleChat'
import { StudioTechnicalChat } from './StudioTechnicalChat'
import {
  hasVisibleLiveAsk,
  latestHudAsk,
  type StudioModifyActions,
  type StudioModifyChatModel,
  type StudioModifyChrome,
  type StudioModifyHudModel,
} from './studioModifyTypes'

export function StudioModifyPanel({
  chrome,
  hud,
  chat,
  actions,
}: {
  chrome: StudioModifyChrome
  hud: StudioModifyHudModel
  chat: StudioModifyChatModel
  actions: StudioModifyActions
}) {
  const {
    panelRef,
    chatOpen,
    simpleMode,
    showCompact,
    busy,
    forceSheet,
    onLeaveStudio,
  } = chrome
  const {
    app,
    settings,
    workerKind,
    awaitingUser,
    hudAsk: hudAskOverride,
    remember,
    hudPhase,
    softProgress,
    waitElapsedMs,
    liveTokPerSec,
    waitEtaLabel,
    keepAliveActive,
    bgTipVisible,
  } = hud
  const {
    autofixNote,
    emptyCreatePicker,
    createGuidePhase,
    promptFilledHint,
    draft,
    draftImageCount,
    showSessionUsage,
    composerShared,
    actionBar,
    composerInputRef,
    modifyCardRef,
    chatEndRef,
  } = chat
  const {
    onShrink,
    onStow,
    onExpandChat,
    onSend,
    onSendUserText,
    onAnswerAsk,
    onReport,
    onSendErrorDetail,
    onDismissAsk,
    onPromptAction,
    pinBusy,
    onContinue,
    onDismissContinue,
    onDismissAutofixNote,
    onCreateGuideModifyNext,
    onCreateGuideSkip,
    onOpenMessageDetail,
    onDismissBgTip,
    homeActions,
  } = actions
  const tr = useT()
  const hudPlainState = useMemo(
    () => resolveHudPlainState(busy, app.messages, hudPhase),
    [app.messages, busy, hudPhase],
  )
  const hudJobLane = useMemo(
    () =>
      resolveHudJobLane({
        phase: hudPlainState,
        path: lastWritePathFromMessages(app.messages),
      }),
    [app.messages, hudPlainState],
  )
  const hudWorkerKind = workerKind ?? 'cloud'
  const hasLiveAsk = hasVisibleLiveAsk(app.liveAsk, hudAskOverride)
  const hudAsk = useMemo(
    () =>
      hudAskOverride !== undefined
        ? hudAskOverride
        : awaitingUser || hasLiveAsk
          ? latestHudAsk(app)
          : null,
    [app, awaitingUser, hasLiveAsk, hudAskOverride],
  )
  const messageGroups = useMemo(
    () => groupChatMessages(app.messages),
    [app.messages],
  )
  const simpleMessages = useMemo(
    () => filterSimpleTranscript(app.messages),
    [app.messages],
  )
  const progressGate = useMemo(
    () => resolveStudioProgressGate(app, tr),
    [app, tr],
  )
  const continueBar = (
    <StudioProgressGateBar
      gate={progressGate}
      busy={busy}
      hudAskVisible={Boolean(hudAsk && (awaitingUser || hasLiveAsk))}
      onAnswerAsk={onAnswerAsk}
      onReport={onReport}
      onContinue={onContinue}
      onDismissContinue={onDismissContinue}
    />
  )
  const ask = {
    busy,
    awaitingUser,
    hasLiveAsk,
    onAnswerAsk,
    onSendUserText,
    onReport,
    onSendErrorDetail,
    onDismissAsk,
    onPromptAction,
    pinBusy,
    remember,
    homeActions,
  }
  const [sheetOpen, setSheetOpen] = useState(() => busy || awaitingUser)
  const prevNeedSheet = useRef(busy || awaitingUser)
  useEffect(() => {
    const need = busy || awaitingUser
    if (need && !prevNeedSheet.current) setSheetOpen(true)
    prevNeedSheet.current = need
  }, [awaitingUser, busy])
  const showSheet =
    chatOpen ||
    Boolean(forceSheet) ||
    (simpleMode && showCompact && sheetOpen)
  const showStatusOnly = showCompact && !simpleMode
  const showAskHudInline = Boolean(
    (awaitingUser || hasLiveAsk) &&
      hudAsk &&
      (showStatusOnly || (simpleMode && !showSheet)),
  )
  const hudMainLine = showAskHudInline
    ? ''
    : awaitingUser
      ? tr('studio.hud.plain.awaiting')
      : hudPlainState === 'idle'
        ? tr('studio.hud.plain.collapsed')
        : tr(hudBusyMainKey(hudPlainState, hudJobLane))
  const hudCompanionLine =
    !showAskHudInline && busy && hudPlainState !== 'idle'
      ? tr(hudWorkerKey(hudWorkerKind))
      : ''
  useLayoutEffect(() => {
    if (!showSheet) return
    const jump = () => scrollChatToLatest(chatEndRef.current)
    jump()
    const id = requestAnimationFrame(jump)
    return () => cancelAnimationFrame(id)
  }, [app.messages, chatEndRef, showSheet])
  const onCollapseSheet = () => {
    if (simpleMode) setSheetOpen(false)
    else onShrink()
  }
  return (
    <aside
      ref={panelRef}
      id="studio-modify-panel"
      data-sepzap-studio-chrome="true"
      className={`studio-dock${busy ? ' is-busy' : ''}${
        showSheet ? ' is-sheet' : ''
      }`}
      role="dialog"
      aria-label={tr('studio.aria.editApp')}
      aria-live={showCompact ? 'polite' : undefined}
    >
      {showSheet ? (
        <div className="studio-dock-sheet">
          <StudioModifyPanelHead
            busy={busy}
            liveTokPerSec={liveTokPerSec}
            onShrink={onCollapseSheet}
            onStow={onStow}
            onLeaveStudio={forceSheet ? onLeaveStudio : undefined}
          />
          {chatOpen && busy ? (
            <div className="studio-modify-panel-mini-progress" aria-hidden="true">
              <span style={{ width: `${softProgressPercent(softProgress)}%` }} />
            </div>
          ) : null}
          {simpleMode ? (
            <StudioSimpleChat
              autofixNote={autofixNote}
              onDismissAutofixNote={onDismissAutofixNote}
              emptyCreatePicker={emptyCreatePicker}
              createGuidePhase={createGuidePhase}
              promptFilledHint={promptFilledHint}
              draft={draft}
              draftImageCount={draftImageCount}
              modifyCardRef={modifyCardRef}
              chatEndRef={chatEndRef}
              messages={simpleMessages}
              historyApp={app}
              onSend={onSend}
              onCreateGuideModifyNext={onCreateGuideModifyNext}
              onCreateGuideSkip={onCreateGuideSkip}
              {...ask}
            />
          ) : (
            <StudioTechnicalChat
              autofixNote={autofixNote}
              onDismissAutofixNote={onDismissAutofixNote}
              emptyCreatePicker={emptyCreatePicker}
              createGuidePhase={createGuidePhase}
              promptFilledHint={promptFilledHint}
              draft={draft}
              draftImageCount={draftImageCount}
              modifyCardRef={modifyCardRef}
              chatEndRef={chatEndRef}
              messageGroups={messageGroups}
              historyApp={app}
              onSend={onSend}
              onCreateGuideModifyNext={onCreateGuideModifyNext}
              onCreateGuideSkip={onCreateGuideSkip}
              onOpenMessageDetail={onOpenMessageDetail}
              {...ask}
            />
          )}
        </div>
      ) : null}
      {showStatusOnly || (simpleMode && busy && !showSheet) ? (
        <StudioCompactHud
          dense={simpleMode && !showStatusOnly}
          busy={busy}
          awaitingUser={awaitingUser}
          softProgress={softProgress}
          waitElapsedMs={waitElapsedMs}
          liveTokPerSec={liveTokPerSec}
          waitEtaLabel={waitEtaLabel}
          hudPlainState={hudPlainState}
          hudMainLine={hudMainLine}
          hudCompanionLine={hudCompanionLine}
          keepAliveActive={keepAliveActive}
          bgTipVisible={bgTipVisible}
          continueBar={showStatusOnly ? continueBar : null}
          onDismissBgTip={onDismissBgTip}
        >
          {showStatusOnly && (awaitingUser || hasLiveAsk) && hudAsk ? (
            <StudioAskHud hudAsk={hudAsk} {...ask} />
          ) : null}
        </StudioCompactHud>
      ) : null}
      {simpleMode && (awaitingUser || hasLiveAsk) && !showSheet && hudAsk ? (
        <StudioAskHud hudAsk={hudAsk} {...ask} />
      ) : null}
      {(simpleMode && showCompact && !sheetOpen) || showStatusOnly ? (
        <button
          type="button"
          className="studio-dock-expand"
          onClick={
            showStatusOnly ? onExpandChat : () => setSheetOpen(true)
          }
        >
          {tr('studio.chat.open')}
        </button>
      ) : null}
      <div className="studio-dock-bar">
        {!showStatusOnly ? continueBar : null}
        {showSessionUsage && app.sessionUsage ? (
          <div className="studio-session-usage" aria-live="polite">
            {formatSessionUsageLine(app.sessionUsage, {
              trackCostCny: settings.trackCostCny !== false,
            })}
          </div>
        ) : null}
        {showSheet &&
        simpleMode &&
        (awaitingUser || hasLiveAsk) &&
        hudAsk ? (
          <StudioAskHud hudAsk={hudAsk} {...ask} />
        ) : null}
        {actionBar}
        <StudioComposer
          ref={composerInputRef}
          {...composerShared}
          showStop
          compact
          variant={awaitingUser ? 'ask' : 'full'}
        />
      </div>
    </aside>
  )
}
