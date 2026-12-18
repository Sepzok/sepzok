import {
  useMemo,
  useEffect,
} from 'react'
import { setAgentLlmLivePreview } from '../../../lib/agent/llmLivePreview'
import { requestOpenAppReport } from '../../../lib/diagnostics/appReport.ts'
import { loadSettings } from '../../../lib/settings'
import { resolveCreateFootConfirmSurface } from '../../../lib/studio/createFootConfirm.ts'
import { createPageShowsComposer } from '../../../lib/studio/createSurfaces.ts'
import { resolveStudioProgressGate } from '../../../lib/studio/progressGate.ts'
import { describeStudioSurface } from '../../../lib/studio/surfaceAllowance.ts'
import {
  resolveHudPlainState,
  resolveHudJobLane,
  lastWritePathFromMessages,
  hudWorkerKindFromSettings,
  hudBusyMainKey,
  hudWorkerKey,
} from '../../../lib/studioHudPlain'
import { StudioProgressGateBar } from '../StudioProgressGateBar'
import {
  resolveSessionHudAsk,
  createSheetAskPlacement,
  activeAskMessageId,
} from '../studioModifyTypes'

export function useStudioHud(studioBag: Record<string, any>) {
  const {
    app,
    awaitingUser,
    busy,
    continueRun,
    createComposerOpen,
    createImCommandSurface,
    createImFootCommands,
    createPage,
    createPrefsAsk,
    draftSnap,
    features,
    handleAnswerAsk,
    handleDismissContinue,
    hudPhase,
    iterateScope,
    liveAsk,
    planFootBridge,
    previewCoversList,
    settings,
    studioModelTick,
    studioTextTier,
    tr,
    surfaceAllow,
  } = studioBag
  const hudAsk = useMemo(() => {
    if (createPrefsAsk) {
      return {
        question: tr(createPrefsAsk.questionKey),
        options: createPrefsAsk.options.map((opt) => tr(opt.labelKey)),
        purpose: 'choice' as const,
      }
    }
    return resolveSessionHudAsk({
      liveAsk,
      awaitingUser,
      app,
    })
  }, [app, awaitingUser, createPrefsAsk, liveAsk, tr])
  const progressGate = useMemo(
    () => resolveStudioProgressGate(app, tr),
    [app, tr],
  )
  const planFloor = Boolean(features.showCreateGuide)
  const askPlacement = createSheetAskPlacement({
    previewCoversList,
    prefsAsk: Boolean(createPrefsAsk),
    purpose: hudAsk?.purpose,
    planFloor,
    hasTranscriptAskId: Boolean(
      activeAskMessageId(
        app.messages,
        awaitingUser,
        Boolean(liveAsk?.question),
      ),
    ),
  })
  const composerHiddenForConfirm = !createPageShowsComposer({
    page: createPage,
    opened: createComposerOpen || awaitingUser,
  })
  const footConfirmSurface = resolveCreateFootConfirmSurface({
    hasSheetAsk: Boolean(hudAsk && askPlacement),
    footChrome: planFootBridge?.chrome ?? 'none',
    iterateActionIds:
      createImCommandSurface === 'iterate_foot'
        ? createImFootCommands.map((row) => row.id)
        : [],
    foldExtraNotes:
      (createPage === 'plan' || createPage === 'preview') &&
      !iterateScope &&
      composerHiddenForConfirm,
  })
  const foldRevealIntoConfirm =
    footConfirmSurface.kind === 'plan-actions' &&
    footConfirmSurface.actions.includes('extra_notes')
  const progressGateBar = (
    <StudioProgressGateBar
      gate={progressGate}
      busy={busy}
      hudAskVisible={Boolean(hudAsk && askPlacement)}
      onAnswerAsk={(opt, chipId) => void handleAnswerAsk(opt, chipId)}
      onReport={() => requestOpenAppReport({ app, surface: 'studio' })}
      onContinue={() => void continueRun()}
      onDismissContinue={() => void handleDismissContinue()}
    />
  )
  const createPrefsRememberUi = createPrefsAsk
    ? {
        checked: createPrefsAsk.remember,
        onChange: createPrefsAsk.setRemember,
        label: tr('studio.createPrefs.remember'),
      }
    : undefined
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
    [app, hudPlainState],
  )
  const hudWorkerKind = useMemo(
    () =>
      hudWorkerKindFromSettings({
        settings: loadSettings(),
        writeTier: studioTextTier,
      }),
    [app, settings, studioModelTick, studioTextTier],
  )

  const hudBusyStatusText =
    hudPlainState === 'idle'
      ? ''
      : `${tr(hudBusyMainKey(hudPlainState, hudJobLane))} · ${tr(hudWorkerKey(hudWorkerKind))}`
  useEffect(() => {
    if (!busy) setAgentLlmLivePreview('')
  }, [busy])
  const surfaceFinishBlocked = describeStudioSurface(
    app,
    draftSnap,
    surfaceAllow,
  ).finishBlocked
  return {
    hudAsk,
    progressGate,
    planFloor,
    askPlacement,
    composerHiddenForConfirm,
    footConfirmSurface,
    foldRevealIntoConfirm,
    progressGateBar,
    createPrefsRememberUi,
    hudPlainState,
    hudJobLane,
    hudWorkerKind,
    hudBusyStatusText,
    surfaceFinishBlocked,
  }
}
