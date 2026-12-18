import { listVisiblePlanActionScope } from '../../../lib/createGuide/ideaAppActions.ts'
import { requestOpenAppReport } from '../../../lib/diagnostics/appReport.ts'
import { parseCreateImActionId } from '../../../lib/studio/createImIntent.ts'
import {
  createPlanEdition,
  isCreateExecuting,
  keepCreateExecuteOnApp,
} from '../../../lib/studio/createPlan.ts'
import { hasPreviewableCreateLayout } from '../../../lib/studio/createLayout.ts'
import { planWorkStatus } from '../../../lib/studio/createSurfaces.ts'
import { serializeCreatePlanQuotePayload } from '../../../lib/studio/createPlanQuote.ts'
import { assignCreateFloors } from '../../../lib/studio/createSurfaceBridge.tsx'
import { setCreatePageOpenSource } from '../../../lib/studio/createPageOpenSource.ts'
import { requireSessionActions } from '../../../lib/studio/sessionActions.ts'
import { emitStudioEvent } from '../../../lib/studio/studioEvents/index.ts'
import { CreateFootConfirm } from '../CreateFootConfirm'
import { CreateHistoryPanel } from '../CreateHistoryPanel'
import { CreatePlanPin } from '../CreatePlanPin'
import { CreateWorkStage } from '../CreateSurfacePager'

export function useStudioPlanFloors(studioBag: Record<string, any>) {
  const {
    app,
    appRef,
    applyCreatePage,
    requestManualCollapse,
    awaitingUser,
    busy,
    createImWorking,
    createPage,
    createPlanQuote,
    createPrefsRememberUi,
    dispatchCreateImIntent,
    draftSnap,
    features,
    focusComposer,
    footConfirmSurface,
    handleAnswerAsk,
    handleDismissAsk,
    homeActions,
    hudAsk,
    ideaActionCatalog,
    ideaBenchModel,
    ideaScopeOpen,
    iterateScope,
    liveCreatePlanRef,
    makeFollowUpSentRevision,
    occupancy,
    openIdeaScope,
    persistCreatePlan,
    planFootBridge,
    pluginHost,
    scopeCascade,
    setAutoMakeBanner,
    setKeepForegroundBanner,
    setCreateComposerMode,
    setCreateComposerOpen,
    setCreatePlanQuote,
    setPlanFootBridge,
    showIdeaScopeBar,
    tr,
    writeFirstAwaitingRevision,
    previewUsableLatch,
    openCreateRun,
    listRestoreVersions,
    readRestoreVersionRecord,
    restoreAppVersion,
    restorePlanEdition,
    restoreBusy,
  } = studioBag
  const previewLayoutReady =
    hasPreviewableCreateLayout(app.files) || Boolean(previewUsableLatch)
  const createFoot = (
            <CreateFootConfirm
              surface={footConfirmSurface}
              plan={
                footConfirmSurface.kind === 'plan-actions'
                  ? {
                      busy: planFootBridge?.busy ?? createImWorking,
                      rememberChecked:
                        planFootBridge?.rememberChecked ?? true,
                      onRememberChange: (next) =>
                        planFootBridge?.onRememberChange(next),
                      onAcceptAuto: () => planFootBridge?.onAcceptAuto(),
                      onDeclineManual: () =>
                        planFootBridge?.onDeclineManual(),
                      onRun: () => planFootBridge?.onRun(),
                      autoStartWaitStartedAtMs:
                        planFootBridge?.autoStartWaitStartedAtMs ?? null,
                      onCancelAutoStartWait: () =>
                        planFootBridge?.onCancelAutoStartWait?.(),
                      onHoldAutoStartWait: () =>
                        planFootBridge?.onHoldAutoStartWait?.(),
                      onOpenInput: () =>
                        dispatchCreateImIntent({
                          ...parseCreateImActionId('open_input'),
                          label: tr('studio.createIm.extraNotes'),
                          actionId: 'open_input',
                        }),
                      onCancelInput: () =>
                        dispatchCreateImIntent({
                          ...parseCreateImActionId('cancel_input'),
                          label: tr('studio.createIm.cancelInput'),
                          actionId: 'cancel_input',
                        }),
                      onIdeaScope: () =>
                        dispatchCreateImIntent({
                          ...parseCreateImActionId('idea_scope'),
                          label: tr('studio.createIm.iterateScope'),
                          actionId: 'idea_scope',
                        }),
                      onExtraNotes: () => {
                        setCreateComposerMode('chat')
                        setCreateComposerOpen(true)
                      },
                    }
                  : undefined
              }
              hudAsk={
                footConfirmSurface.kind === 'llm-ask' ? hudAsk : null
              }
              askActions={
                footConfirmSurface.kind === 'llm-ask'
                  ? {
                      busy,
                      awaitingUser,
                      onAnswerAsk: (opt, chipId) =>
                        void handleAnswerAsk(opt, chipId),
                      onReport: () =>
                        requestOpenAppReport({ app, surface: 'studio' }),
                      onDismissAsk: () => void handleDismissAsk(),
                    }
                  : undefined
              }
              askRemember={
                footConfirmSurface.kind === 'llm-ask'
                  ? createPrefsRememberUi
                  : undefined
              }
              homeActions={
                footConfirmSurface.kind === 'llm-ask'
                  ? homeActions
                  : undefined
              }
            />
  )
  const createPlanBody = (
            features.showCreateGuide ? (
              <CreatePlanPin
                planCountdownLease={studioBag.planCountdownLease}
                plan={app.createPlan}
                spec={app.appSpec}
                files={app.files}
                appName={app.name}
                busy={createImWorking}
                workStatus={planWorkStatus({
                  executing: isCreateExecuting(app.createPlan),
                  agentBusy: Boolean(busy),
                  occupancy,
                })}
                onViewApp={() => {
                  setCreatePageOpenSource('manual')
                  openCreateRun()
                }}
                paused={awaitingUser}
                makeFollowUpSentRevision={makeFollowUpSentRevision}
                awaitingPlanThenMake={writeFirstAwaitingRevision != null}
                onPlanFootConfirm={setPlanFootBridge}
                scopeActions={listVisiblePlanActionScope({
                  plan: app.createPlan,
                  capabilityIds: draftSnap.capabilityIds,
                  invokeActionKeys: draftSnap.invokeActionKeys,
                  catalog: ideaActionCatalog,
                })}
                onAutoMakeStarted={() => {
                  setKeepForegroundBanner(false)
                  setAutoMakeBanner(true)
                }}
                onConfirm={() => {
                  appRef.current = keepCreateExecuteOnApp(appRef.current, {
                    ...appRef.current,
                    createPlan: liveCreatePlanRef.current,
                  })
                  // Pin start / make-follow-up must host-make. Without this, an
                  // idea card makes shouldHostMakeCreatePlan false and adopt
                  // clears a usable unconfirmed plan before layout can run.
                  requireSessionActions(pluginHost).confirmHostMake()
                  setKeepForegroundBanner(true)
                  // Stay on the plan page: PlanLiveBar (foot band) is the
                  // realtime surface. Jumping to process hides it immediately.
                }}
                quote={createPlanQuote}
                onQuote={(next) => {
                  setCreatePlanQuote((cur) => {
                    const action =
                      next.source === 'spec'
                        ? 'studio.spec.quote'
                        : 'studio.plan.quote'
                    return (
                      emitStudioEvent(
                        {
                          action,
                          from: 'host',
                          payload: serializeCreatePlanQuotePayload(next),
                        },
                        { quote: cur },
                      ).quote ?? null
                    )
                  })
                  // Plan / preview hide the composer until opened; quoting must
                  // reveal it so the quote chip is visible for the next note.
                  if (createPage === 'plan' || createPage === 'preview') {
                    setCreateComposerMode('chat')
                    setCreateComposerOpen(true)
                  }
                  focusComposer()
                }}
                onChange={(update) => {
                  const current = appRef.current.createPlan
                  if (!current) return
                  persistCreatePlan(update(current))
                }}
              />
            ) : null
  )
  assignCreateFloors(pluginHost, {
      idea: {
        iterateScope,
        showIdeaScope: createPage === 'idea' && showIdeaScopeBar,
        ideaScopeOpen,
        ideaSurfaceActive: showIdeaScopeBar,
        scope: scopeCascade,
        inspireLabel: tr('studio.createIm.inspire'),
        inspireDisabled: createImWorking,
        onOpenInspire: () => openIdeaScope({ preserve: true }),
        bench: ideaBenchModel,
      },
      plan: { body: createPlanBody },
      history: {
        body: (
          <CreateHistoryPanel
            app={app}
            active={createPage === 'history'}
            busy={Boolean(busy) || Boolean(restoreBusy)}
            listVersions={listRestoreVersions}
            readVersionRecord={readRestoreVersionRecord}
            onRestore={restoreAppVersion}
            onRestorePlan={restorePlanEdition}
          />
        ),
      },
      preview: previewLayoutReady ? (
          <CreateWorkStage
            occupancy="preview"
            making={false}
            ask={null}
            process={null}
            versionLabel={tr('studio.createPlan.editionNth', {
              n: createPlanEdition(app.createPlan),
            })}
          />
        ) : null,
      previewReady: previewLayoutReady,
      foot: createFoot,
      requestedPage:
        createPage === 'idea' ||
        createPage === 'plan' ||
        createPage === 'preview' ||
        createPage === 'history'
          ? createPage
          : 'process',
      onDismissPage: () => {
        if (typeof requestManualCollapse === 'function') {
          void requestManualCollapse()
          return
        }
        applyCreatePage('process')
      },
      onRequestPage: (page) => {
        setCreatePageOpenSource('manual')
        applyCreatePage(page)
      },
  })
  return { createFoot, createPlanBody }
}
