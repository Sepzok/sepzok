import { setAgentLlmLivePreview } from '../../../lib/agent/llmLivePreview.ts'
import { clearStudioRunLease } from '../../../lib/studioRunLease'
import { releaseHostDeviceWake } from '../../../lib/deviceHost'
import { releaseTaskKeepAlive, transferStudioKeepAlive } from '../../../lib/taskKeepAlive'
import { isTechnicalChatEnabled } from '../../../lib/llm/technicalChatDisplay.ts'
import { formatCreatePlanStartPrompt, hasUsableCreatePlan, createMakePhase, isCreatePlanConfirmed, isCreateExecuting } from '../../../lib/studio/createPlan.ts'
import { applyHostMakeOnApp } from '../../../lib/studio/studioEvents/index.ts'
import { hydrateCreatePlanFromFiles, stampPlanFilesOnApp } from '../../../lib/studio/planSync.ts'
import { isEmptyStarterApp } from '../../../lib/studio/emptyStarter.ts'
import { shouldAutoStartCreatePlan, loadCreatePlanAutoMakePref, shouldFlushQueuedCreatePlanMake, shouldRescueCreatePlanLayout, shouldSendCreatePlanMakeFollowUp } from '../../../lib/studio/createPlanAutoMake.ts'
import {
  isPromoRemixEligibleForContinue,
  takePromoRemixContinue,
  uninstallCreateReplay,
} from '../../../lib/studio/createReplay.ts'
import { writeRunDurationEwma } from '../../../lib/studioWaitProgress'
import { takeCreateNotesFollowUp, shouldFlushCreateNotesAfterRun, wrapCreateFillIterateAgentPrompt } from '../../../lib/studio/createNoteQueue.ts'
import {
  pickCreateReplayToolPhase,
  replayToolPhaseNeedsHostMakeFirst,
} from '../../../lib/studio/createReplayPhases.ts'
import { confirmCreatePlanAfterReplay } from '../../../lib/studio/confirmCreatePlanAfterReplay.ts'
import { getLocale } from '../../../lib/i18n/runtime.ts'

import { studioAgentRunCtx as __ctx } from './studioAgentRunCtx.ts'

export async function runStudioAgentRunFinally(): Promise<void> {
  const {
    scope,
    executeStudioAgentRun, hostRef, stopEpochRef,
    abortRef, nativeRunIdRef, firstCreateBusyRef, setBusy, setAwaitingUser,
    setActiveEstTurns, setHudPhase, setSoftProgress, softProgressRef, setWaitElapsedMs, setWaitEta,
    busyStartedAtRef, phaseStartedAtRef, phaseForProgressRef,
    keepAliveRef, setKeepAliveActive,
    pendingRedirectRef,
    pendingHardForkAskRef, pendingCreatePlanSubmitRef, pendingContinueMakingRef, createNotesRef, lockMakeFollowUp, writeFirstAwaitingRevisionRef,
    makeFollowUpSentRevisionRef, layoutRescueRevisionRef, awaitingUserRef, tr,
    persist, persistChain, appRef, stowCurrentPanel,
    panelStateRef,
    runEpoch, controller,
    runEffortKey,
  } = __ctx
  const persistRun = (next: import('../../../types').PocketApp) =>
    persist(
      next,
      scope.studioBackend.available ? { preserveDiskFiles: true } : undefined,
    )
  let runCompletedOk = __ctx.runCompletedOk
  let nativeAwaiting = __ctx.nativeAwaiting
  let pausedForAsk = __ctx.pausedForAsk
  let chainedRun = __ctx.chainedRun
  let promoFinished = __ctx.promoFinished
  let surface = __ctx.surface
  let harnessSnap = __ctx.harnessSnap
    // A newer run owns the shared refs if this controller was replaced.
    if (abortRef.current !== controller) return
    const started = busyStartedAtRef.current
    if (runCompletedOk && started != null) {
      writeRunDurationEwma(runEffortKey, Date.now() - started)
    }
    busyStartedAtRef.current = null
    phaseStartedAtRef.current = null
    phaseForProgressRef.current = null
    softProgressRef.current = 0
    setSoftProgress(0)
    setWaitElapsedMs(0)
    setWaitEta(null)
    setActiveEstTurns(null)
    const previous = keepAliveRef.current
    keepAliveRef.current = null
    setKeepAliveActive(false)
    type NextRun = typeof import('./executeStudioAgentRun.ts').executeStudioAgentRun
    const queueNext = (...[target, prompt, base, images, options]: Parameters<NextRun>) => {
      const preparing = transferStudioKeepAlive(previous)
      if (preparing) scope.preparingRef.current = preparing
      queueMicrotask(async () => {
        try {
          if (stopEpochRef.current !== runEpoch || preparing?.released) return
          await executeStudioAgentRun(target, prompt, base, images, { ...options, preparing })
        } finally {
          // Also covers a live-limit cancellation before adoption.
          releaseTaskKeepAlive(preparing)
          if (preparing && scope.preparingRef.current === preparing) scope.preparingRef.current = null
        }
      })
    }
    try {
    if (abortRef.current === controller) {
      releaseHostDeviceWake()
    }
    persistChain.current = persistChain.current.catch(() => {})
    if (!nativeAwaiting) {
      clearStudioRunLease()
      nativeRunIdRef.current = null
    }
    setBusy(false)
    setAgentLlmLivePreview('')
    setHudPhase(null)
    const queuedRedirect = pendingRedirectRef.current
    const queuedHardFork = pendingHardForkAskRef.current
    const userStopped = stopEpochRef.current !== runEpoch
    firstCreateBusyRef.current = false
    if (userStopped) {
      pendingRedirectRef.current = null
      pendingHardForkAskRef.current = null
      pendingCreatePlanSubmitRef.current = null
      pendingContinueMakingRef.current = null
      createNotesRef.current = []
      const stopRev = appRef.current.createPlan?.revision
      if (typeof stopRev === 'number') lockMakeFollowUp(stopRev)
    } else if (queuedHardFork) {
      pendingHardForkAskRef.current = null
      const ask = {
        question: queuedHardFork.question,
        options: queuedHardFork.options,
        purpose: 'choice' as const,
        acceptLabel: tr('studio.ask.accept'),
        continueEditLabel: tr('studio.ask.continueEdit'),
        askedAt: Date.now(),
      }
      const withAsk = {
        ...appRef.current,
        pendingAsk: ask,
      }
      appRef.current = withAsk
      setAwaitingUser(true)
      hostRef.current.openAskPanel()
      void persistRun(withAsk)
    } else if (!userStopped && queuedRedirect) {
      pendingRedirectRef.current = null
      const redirectBase = appRef.current
      appRef.current = redirectBase
      chainedRun = true
      queueNext(scope,
        queuedRedirect.display,
        redirectBase,
        queuedRedirect.images,
        { agentUserPrompt: queuedRedirect.agentUserPrompt },
      )
    } else if (
      shouldFlushCreateNotesAfterRun({
        hasQueuedRedirect: false,
        pausedForAsk: pausedForAsk || nativeAwaiting,
        userStopped,
      })
    ) {
      const pendingPlan = pendingCreatePlanSubmitRef.current
      const pendingMake = pendingContinueMakingRef.current
      let followUpQueued = false
      if (pendingPlan) {
        pendingCreatePlanSubmitRef.current = null
        const planBase = appRef.current
        followUpQueued = true
        chainedRun = true
        queueNext(scope, pendingPlan, planBase, undefined, {
          skipUserMessage: true,
        })
      } else if (pendingMake) {
        pendingContinueMakingRef.current = null
        let planBase = appRef.current
        const followRev = planBase.createPlan?.revision ?? 0
        const hydratedPlan =
          hydrateCreatePlanFromFiles(planBase.files, planBase.createPlan) ||
          planBase.createPlan
        const usableNow = hasUsableCreatePlan(hydratedPlan)
        const stillStarter = isEmptyStarterApp(planBase.files)
        const makePrompt =
          usableNow && stillStarter
            ? formatCreatePlanStartPrompt(hydratedPlan)
            : pendingMake
        if (
          shouldFlushQueuedCreatePlanMake({
            followUpDue: shouldSendCreatePlanMakeFollowUp({
              usable: usableNow,
              executing: isCreateExecuting(planBase.createPlan),
              confirmed: isCreatePlanConfirmed(planBase.createPlan),
              emptyStarter: stillStarter,
              awaitingPlanThenMake:
                writeFirstAwaitingRevisionRef.current != null,
              sentRevision: makeFollowUpSentRevisionRef.current,
              revision: followRev,
            }),
            phase: createMakePhase({
              files: planBase.files,
              plan: hydratedPlan,
              makeRequested: writeFirstAwaitingRevisionRef.current != null,
            }),
            sentRevision: makeFollowUpSentRevisionRef.current,
            revision: followRev,
          })
        ) {
          // Re-seal in case tool_end queued the prompt before host-make landed.
          if (usableNow && !isCreateExecuting(planBase.createPlan)) {
            planBase = stampPlanFilesOnApp(applyHostMakeOnApp(planBase))
            appRef.current = planBase
            void persistRun(planBase)
          }
          lockMakeFollowUp(followRev)
          followUpQueued = true
          chainedRun = true
          queueNext(scope, makePrompt, planBase, undefined, {
            skipUserMessage: true,
          })
        }
      } else {
        const planBase = appRef.current
        const hydratedPlan =
          hydrateCreatePlanFromFiles(planBase.files, planBase.createPlan) ||
          planBase.createPlan
        const followRev = hydratedPlan?.revision ?? planBase.createPlan?.revision ?? 0
        const stillStarter = isEmptyStarterApp(planBase.files)
        const usableNow = hasUsableCreatePlan(hydratedPlan)
        if (
          stillStarter &&
          shouldSendCreatePlanMakeFollowUp({
            usable: usableNow,
            executing: isCreateExecuting(planBase.createPlan),
            confirmed: isCreatePlanConfirmed(planBase.createPlan),
            emptyStarter: true,
            awaitingPlanThenMake:
              writeFirstAwaitingRevisionRef.current != null,
            sentRevision: makeFollowUpSentRevisionRef.current,
            revision: followRev,
          })
        ) {
          let sealed = planBase
          if (usableNow && !isCreateExecuting(planBase.createPlan)) {
            sealed = stampPlanFilesOnApp(applyHostMakeOnApp(planBase))
            appRef.current = sealed
            void persistRun(sealed)
          }
          lockMakeFollowUp(followRev)
          followUpQueued = true
          chainedRun = true
          const prompt = formatCreatePlanStartPrompt(hydratedPlan)
          queueNext(scope, prompt, sealed, undefined, {
            skipUserMessage: true,
          })
        } else {
          const { followUp, remaining } = takeCreateNotesFollowUp(
            createNotesRef.current,
          )
          createNotesRef.current = remaining
          if (followUp) {
            followUpQueued = true
            chainedRun = true
            const noteBase = appRef.current
            queueNext(scope, followUp, noteBase)
          }
        }
      }
      if (!followUpQueued) {
        const planBase = appRef.current
        const hydratedPlan =
          hydrateCreatePlanFromFiles(planBase.files, planBase.createPlan) ||
          planBase.createPlan
        const followRev =
          hydratedPlan?.revision ?? planBase.createPlan?.revision ?? 0
        if (
          shouldRescueCreatePlanLayout({
            emptyStarter: isEmptyStarterApp(planBase.files),
            usable: hasUsableCreatePlan(hydratedPlan),
            executing: isCreateExecuting(planBase.createPlan),
            confirmed: isCreatePlanConfirmed(planBase.createPlan),
            awaitingPlanThenMake:
              writeFirstAwaitingRevisionRef.current != null,
            mode: loadCreatePlanAutoMakePref().mode,
            rescuedRevision: layoutRescueRevisionRef.current,
            revision: followRev,
          })
        ) {
          layoutRescueRevisionRef.current = followRev
          let sealed = planBase
          if (!isCreateExecuting(planBase.createPlan)) {
            sealed = stampPlanFilesOnApp(applyHostMakeOnApp(planBase))
            appRef.current = sealed
            void persistRun(sealed)
          }
          lockMakeFollowUp(followRev)
          chainedRun = true
          const prompt = formatCreatePlanStartPrompt(hydratedPlan)
          queueNext(scope, prompt, sealed, undefined, {
            skipUserMessage: true,
          })
        }
      }
    }
    // Technical mode: status HUD auto-stows after a run. Keep HUD open when
    // awaiting user feedback so preview stays usable with ask chips visible.
    // Simple mode keeps the unified HUD open so the user can read the result.
    if (
      !queuedRedirect &&
      isTechnicalChatEnabled() &&
      panelStateRef.current.panel === 'hud' &&
      !awaitingUserRef.current
    ) {
      stowCurrentPanel(true)
    }
    if (
      promoFinished &&
      !chainedRun &&
      !userStopped &&
      stopEpochRef.current === runEpoch &&
      // Only the app that still carries its official 做同款 id may drain
      // global promoContinue — never a later real-model / generated create.
      appRef.current.productRemixReplayId &&
      isPromoRemixEligibleForContinue(appRef.current)
    ) {
      const promo = takePromoRemixContinue(appRef.current.id)
      if (!promo) {
        // The recording is spent: later edits are the user's own and need a real model.
        const done = { ...appRef.current, productRemixReplayId: undefined }
        appRef.current = done
        hostRef.current.onAppChange(done)
        void persistRun(done)
        uninstallCreateReplay()
      }
      if (promo?.kind === 'edit') {
        chainedRun = true
        let base = appRef.current
        const hydratedPlan =
          hydrateCreatePlanFromFiles(base.files, base.createPlan) ||
          base.createPlan
        const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
        let prompt = promo.text
        if (pickCreateReplayToolPhase(prompt) === 'plan') {
          prompt = wrapCreateFillIterateAgentPrompt(prompt, locale)
        }
        if (
          replayToolPhaseNeedsHostMakeFirst(
            base.files,
            hydratedPlan,
            prompt,
          )
        ) {
          base = confirmCreatePlanAfterReplay(base)
          appRef.current = base
          void persistRun(base)
        }
        queueNext(scope, prompt, base)
      }
    }
    const plan = appRef.current.createPlan
    if (!chainedRun && !userStopped && !pausedForAsk && !nativeAwaiting &&
        !awaitingUserRef.current && runCompletedOk && shouldAutoStartCreatePlan({
          usable: hasUsableCreatePlan(plan),
          confirmed: isCreatePlanConfirmed(plan),
          executing: isCreateExecuting(plan),
          revision: plan?.revision ?? 0,
        })) {
      scope.planCountdownLease.park(previous, {
        appId: __ctx.baseApp.id, revision: plan?.revision ?? 0, epoch: runEpoch,
      })
    }
    } finally {
      releaseTaskKeepAlive(previous)
    }
  __ctx.runCompletedOk = runCompletedOk
  __ctx.nativeAwaiting = nativeAwaiting
  __ctx.pausedForAsk = pausedForAsk
  __ctx.chainedRun = chainedRun
  __ctx.promoFinished = promoFinished
  __ctx.surface = surface
  __ctx.harnessSnap = harnessSnap
}
