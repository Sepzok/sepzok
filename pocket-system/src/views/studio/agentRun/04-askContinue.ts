import { useCallback, useEffect } from 'react'
import { requireSessionActions } from '../../../lib/studio/sessionActions.ts'
import { planAskAnswer, type AskChipId } from '../../../lib/agent/askResume'
import { shouldEnqueueLivePlanAnswer } from '../studioModifyTypes'
import { studioAgentStatus } from '../../../lib/studioAgentNative'
import { readStudioRunLease } from '../../../lib/studioRunLease'
import { ownStudioLeaseNativeRunId } from '../../../lib/studioRunResume'
import { firstSuccessNextStepPromptFields } from '../../../lib/studio/transcriptPrompts'
import { shouldOfferFeatureDoneHomeActions, featureDoneHomeCopy } from '../../../lib/studio/firstSuccessPinTip'
import { detectHomeScreenOffer } from '../../../lib/studio/homeScreenOffer'
import { isAppShortcutPinned } from '../../../lib/shortcuts'
import { shouldOfferPackLightAppApk } from '../../../lib/player/eligibility.ts'
import { capabilityOn } from '../../../lib/capability/query.ts'
import { newMsg } from '../studioChatHelpers'
import { isTechnicalChatEnabled } from '../../../lib/llm/technicalChatDisplay.ts'
import { REMEMBER_CHOICE_DEFAULT } from '../../../lib/rememberedChoices.ts'
import { createPlanHasOpenChecklist, resolveCreatePlanChatConfirmAskAnswer } from '../../../lib/studio/createPlan.ts'
import { applyHostDismissOnApp, applyHostModifyOnApp, emitHostContinue, hostActionForAskChip } from '../../../lib/studio/studioEvents/index.ts'
import { resolveAnswerableAsk } from '../../../lib/studio/progressGate.ts'
import { createPrefDef, matchCreatePrefAnswer, rememberCreatePref } from '../../../lib/studio/createPrefs.ts'
import { appendMessageToApp } from '../../../lib/studioPersist'
import type { PocketApp } from '../../../types'

export function useStudioAsk(scope: any) {

  const {
    setAwaitingUser,
    setLiveAsk,
    appRef,
    persist,
    onAppChange,
    hostRef,
    liveAskRef,
    busy,
    liveAnswersRef,
    host,
    pendingRedirectRef,
    abortRef,
    nativeRunIdRef,
    runAgent,
    answerAskRef,
    createPrefsSessionRef,
    setCreatePrefsSession,
    createPrefsRememberRef,
    setCreatePrefsRemember,
    skipCreatePrefsRef,
    createPrefsAnswersRef,
    send,
    createPrefsCustomsRef,
    createPrefsSession,
    createPrefsRemember,
  } = scope

  const dismissPendingAsk = useCallback(async () => {
    setAwaitingUser(false)
    setLiveAsk(null)
    const next: PocketApp = {
      ...applyHostDismissOnApp(appRef.current),
      liveAsk: null,
    }
    try {
      const stamped = await persist(next)
      appRef.current = stamped
    } catch {
      appRef.current = next
      onAppChange(next)
    }
  }, [persist, onAppChange])

  const acceptAskLocally = useCallback(
    async (answer: string) => {
      const h = hostRef.current
      setAwaitingUser(false)
      h.setDraft('')
      h.setDraftImages([])
      let next = appendMessageToApp(
        { ...h.appRef.current, pendingAsk: null },
        newMsg('user', answer),
      )
        next = appendMessageToApp(
          next,
          newMsg('system', h.tr('studio.status.agentDone'), { kind: 'status' }),
        )
      const offerKind = detectHomeScreenOffer()
      const canPack =
        shouldOfferPackLightAppApk(next) && capabilityOn('packApk')
      const alreadyPinned = isAppShortcutPinned(next.id)
      if (
        shouldOfferFeatureDoneHomeActions({
          appId: next.id,
          offerKind,
          canPack,
          alreadyPinned,
          planChecklistOpen: createPlanHasOpenChecklist(next.createPlan),
        })
      ) {
        const copy = featureDoneHomeCopy({
          name: next.name,
          offerKind,
          canPack,
          alreadyPinned,
          tr: h.tr,
        })
        const fields = firstSuccessNextStepPromptFields({
          body: copy.body,
          addLabel: copy.addLabel
            ? h.tr('studio.tip.firstSuccessPin.add')
            : undefined,
          packLabel: copy.packLabel
            ? h.tr('studio.tip.firstSuccessPin.pack')
            : undefined,
          laterLabel: h.tr('studio.tip.firstSuccessPin.later'),
        })
        next = appendMessageToApp(
          next,
          newMsg('assistant', fields.content, fields),
        )
      }
      try {
        const stamped = await persist(next)
        h.appRef.current = stamped
      } catch {
        h.appRef.current = next
        onAppChange(next)
      }
      if (isTechnicalChatEnabled()) {
        // Always fold the surface away when the user accepts the result, even
        // if the accept chip was rendered inside the chat stream (panel was
        // 'chat', not 'hud'). Leaving the chat panel up keeps chatOpen true and
        // makes the next system back get eaten by __sepzokStudioChatBack
        // (shrink to HUD, no leave), so the user has to press back again.
        // stowCurrentPanel also pops a leftover studio-chat history entry.
        h.stowCurrentPanel(true)
      }
    },
    [persist, onAppChange],
  )

  const answerAsk = useCallback(
    async (answer: string, chipId?: AskChipId) => {
      const h = hostRef.current
      const live = liveAskRef.current || h.appRef.current.liveAsk
      const display = answer.trim() || h.tr('studio.ask.continueHint')
      if (shouldEnqueueLivePlanAnswer(busy, live)) {
        liveAnswersRef.current.push({
          question: live.question,
          answer: display,
          options: live.options,
        })
        setLiveAsk(null)
        const next = appendMessageToApp(
          { ...h.appRef.current, liveAsk: null },
          newMsg('user', display),
        )
        try {
          const stamped = await persist(next)
          h.appRef.current = stamped
        } catch {
          h.appRef.current = next
          onAppChange(next)
        }
        return
      }
      const pending = resolveAnswerableAsk(h.appRef.current, h.tr)
      if (!pending?.question) return
      if (chipId === 'focus_composer') {
        h.focusAskComposer()
        return
      }
      let hostAction = hostActionForAskChip({
        chipId,
        answer: display,
        options: pending.options,
        optionActions: pending.optionActions,
      })
      if (!hostAction) {
        const chatConfirm = resolveCreatePlanChatConfirmAskAnswer(
          pending,
          display,
          chipId,
        )
        if (chatConfirm === 'start') hostAction = 'studio.app.make'
        else if (chatConfirm === 'keep') hostAction = 'studio.ask.dismiss'
      }
      if (hostAction === 'studio.app.make') {
        h.setDraft('')
        h.setDraftImages([])
        const started = appendMessageToApp(
          { ...h.appRef.current, pendingAsk: null, liveAsk: null },
          newMsg('user', display),
        )
        h.appRef.current = started
        h.onAppChange(started)
        setAwaitingUser(false)
        setLiveAsk(null)
        void h.persist(started)
        requireSessionActions(host.pluginHost).confirmPlan()
        return
      }
      if (hostAction === 'studio.ask.dismiss') {
        h.setDraft('')
        h.setDraftImages([])
        const kept = appendMessageToApp(
          { ...applyHostDismissOnApp(h.appRef.current), liveAsk: null },
          newMsg('user', display),
        )
        h.appRef.current = kept
        h.onAppChange(kept)
        setAwaitingUser(false)
        setLiveAsk(null)
        void h.persist(kept)
        return
      }
      if (hostAction === 'studio.turn.finish') {
        h.setDraft('')
        h.setDraftImages([])
        const kept = appendMessageToApp(
          { ...h.appRef.current, pendingAsk: null, liveAsk: null },
          newMsg('user', display),
        )
        h.appRef.current = kept
        h.onAppChange(kept)
        setAwaitingUser(false)
        setLiveAsk(null)
        void h.persist(kept)
        return
      }
      if (hostAction === 'studio.app.modify') {
        const patched = applyHostModifyOnApp({
          ...h.appRef.current,
          pendingAsk: null,
        })
        if (patched !== h.appRef.current) {
          h.appRef.current = patched
          h.onAppChange(patched)
        }
      }
      const plan = await planAskAnswer(pending, display, {
        chipId,
        layoutAsk: pending.layoutAsk,
      })
      if (plan.action === 'focus_composer') {
        h.focusAskComposer()
        return
      }
      // Accept must land even if the fill run has not cleared busy yet.
      // Dropping the click leaves preview usable but no user turn.
      if (plan.action === 'accept_local') {
        h.setDraft('')
        h.setDraftImages([])
        await acceptAskLocally(display)
        return
      }
      if (busy) {
        if (plan.action !== 'resume') return
        h.setDraft('')
        h.setDraftImages([])
        const fillBase = {
          ...h.appRef.current,
          pendingAsk: null,
          liveAsk: null,
        }
        h.appRef.current = fillBase
        h.onAppChange(fillBase)
        setAwaitingUser(false)
        setLiveAsk(null)
        pendingRedirectRef.current = {
          display,
          agentUserPrompt: plan.prompt,
        }
        abortRef.current?.abort()
        return
      }
      h.setDraft('')
      h.setDraftImages([])
      // Clear ask UI before resume so native status/subscribe cannot flash the
      // same question back while runAgent starts.
      const fillBase = {
        ...h.appRef.current,
        pendingAsk: null,
        liveAsk: null,
      }
      h.appRef.current = fillBase
      h.onAppChange(fillBase)
      setAwaitingUser(false)
      setLiveAsk(null)
      h.shrinkPanelToHud()
      const nativeId =
        nativeRunIdRef.current ||
        ownStudioLeaseNativeRunId(readStudioRunLease(), h.appRef.current.id) ||
        ''
      const nativeWaiting =
        Boolean(nativeId) &&
        scope.studioBackend.available &&
        studioAgentStatus(nativeId)?.phase === 'awaiting_user'
      await runAgent(display, fillBase, undefined, {
        agentUserPrompt: plan.prompt,
        nativeResume: nativeWaiting,
      })
    },
    [busy, persist, onAppChange, runAgent, acceptAskLocally],
  )

  answerAskRef.current = answerAsk

  const dismissPendingContinue = useCallback(async () => {
    if (!appRef.current.pendingContinue) return
    const next: PocketApp = { ...appRef.current, pendingContinue: null }
    try {
      const stamped = await persist(next)
      appRef.current = stamped
    } catch {
      appRef.current = next
      onAppChange(next)
    }
  }, [persist, onAppChange])

  const continueRun = useCallback(
    async (extra?: string) => {
      const h = hostRef.current
      const pending = h.appRef.current.pendingContinue
      if (!pending) return
      const display = extra?.trim() || h.tr('studio.ask.continueHint')
      if (busy) {
        emitHostContinue(h.appRef.current)
        pendingRedirectRef.current = { display }
        h.setDraft('')
        h.setDraftImages([])
        abortRef.current?.abort()
        return
      }
      h.setDraft('')
      h.setDraftImages([])
      h.shrinkPanelToHud()
      emitHostContinue(h.appRef.current)
      await runAgent(display, h.appRef.current)
    },
    [busy, runAgent],
  )

  function applyCreatePrefAnswer(raw: string) {
    const session = createPrefsSessionRef.current
    if (!session) return
    const prefId = session.queue[session.index]
    if (!prefId) return
    const value = matchCreatePrefAnswer(prefId, raw, (optionId) => {
      const opt = createPrefDef(prefId).options.find((row) => row.id === optionId)
      return opt ? hostRef.current.tr(opt.labelKey) : optionId
    })
    if (!value) {
      setCreatePrefsSession({
        ...session,
        text: `${session.text}\n${raw.trim()}`.trim(),
      })
      return
    }
    if (createPrefsRememberRef.current) rememberCreatePref(prefId, value)
    const answers = { ...session.answers, [prefId]: value }
    if (session.index + 1 < session.queue.length) {
      setCreatePrefsSession({
        ...session,
        index: session.index + 1,
        answers,
      })
      setCreatePrefsRemember(REMEMBER_CHOICE_DEFAULT)
      return
    }
    skipCreatePrefsRef.current = true
    createPrefsAnswersRef.current = answers
    setCreatePrefsSession(null)
    setAwaitingUser(false)
    void send({
      text: session.text,
      images: session.images,
      skipCustomWrap: true,
    })
  }

  function dismissCreatePrefsAsk() {
    const session = createPrefsSessionRef.current
    if (!session) return
    const h = hostRef.current
    h.setDraft(session.text)
    h.setDraftImages(session.images)
    skipCreatePrefsRef.current = false
    createPrefsAnswersRef.current = undefined
    createPrefsCustomsRef.current = undefined
    setCreatePrefsSession(null)
    setAwaitingUser(false)
  }

  const createPrefsAsk = createPrefsSession
    ? {
        questionKey: createPrefDef(createPrefsSession.queue[createPrefsSession.index]!)
          .questionKey,
        options: createPrefDef(
          createPrefsSession.queue[createPrefsSession.index]!,
        ).options.map((opt) => ({ id: opt.id, labelKey: opt.labelKey })),
        remember: createPrefsRemember,
        setRemember: setCreatePrefsRemember,
        answer: applyCreatePrefAnswer,
        dismiss: dismissCreatePrefsAsk,
      }
    : null

  return {
    answerAsk,
    continueRun,
    dismissPendingAsk,
    dismissPendingContinue,
    createPrefsAsk,
  }
}

export function useStudioPendingAsk(scope: any) {

  const {
    app,
    setAwaitingUser,
  } = scope

  useEffect(() => {
    if (app.pendingAsk?.question) setAwaitingUser(true)
  }, [app.id, app.pendingAsk?.question])

}
