import { aiGuidance } from '../../../lib/firstRun/aiGuidance.ts'
import { readPointsGate } from '../../../lib/cloud/pointsGate.ts'
import { getCloudSessionToken } from '../../../lib/cloud/prefs.ts'
import { planCreateSendGate } from '../../../lib/studio/planCreateSendGate.ts'
import { prepareStudioLogin, consumeStudioRequest, recoverStudioDraft, cancelStudioLogin } from '../../../lib/firstRun/studioLogin.ts'
import { requestHostConfirm } from '../../../lib/hostDialog.ts'
import { studioGenerationBlockReason } from '../../../lib/studio/createOffline.ts'
import { useCallback, useEffect, useRef } from 'react'
import { requireSessionActions } from '../../../lib/studio/sessionActions.ts'
import { shouldAdvanceCreateGuideModify } from '../../../lib/lazyCreate'
import { planBusyComposerAction, studioRedirectAgentPrefix } from '../studioModifyTypes'
import { classifyBusyBarge } from '../../../lib/llm/classifyBusyBarge.ts'
import { readAbsorbFlagsForPack } from '../../../lib/agent/kernel/absorbFlags.ts'
import { resolveStudioHarness } from '../../../lib/agent/harnessPacks/index.ts'
import { appendAgentEvent } from '../../../lib/llm/agentEventLog.ts'
import { segmentCutIsDue } from '../../../lib/chatTimeline/sendCut.ts'
import { isMinicpmOnDeviceModel } from '../../../lib/llm/ondevice/catalog.ts'
import { resolveStudioRunModel } from '../../../lib/llm/slotPrefs.ts'
import { isStudioNeedLoginError, settingsForLocalAppCreate } from '../../../lib/studio/createOffline.ts'
import { interceptStudioHttpGatewaySend } from '../../../lib/gateway/interceptStudioHttpGatewaySend.ts'
import { requestHttpGatewaySetup } from '../../../lib/gateway/httpGatewaySetupHost.ts'
import { injectStudioAgentLive } from '../../../lib/studioAgentNative'
import { readStudioRunLease } from '../../../lib/studioRunLease'
import { ownStudioLeaseNativeRunId } from '../../../lib/studioRunResume'
import { resolveRunEffort } from '../../../lib/agent/effortTier'
import { clearShareAutoSubmit, consumeShareAutoSubmit, peekShareAutoSubmit } from '../../../lib/shareCompose.ts'
import { recordAndSoftParts } from '../../../lib/diagnostics/userFacingError'
import { alreadyHasSoftError } from '../../../lib/studio/studioFailHint.ts'
import { ideaTextFromStudioInputs, resolveLiveStudioHarness } from '../../../lib/studio/liveHarness.ts'
import { ApiConfigError } from '../../../lib/chatClient'
import { loadSettings } from '../../../lib/settings'
import type { PickedImage } from '../../../lib/pickImageFiles'
import { isCreatePlanConfirmed, seedCreatePlanOnApp, shouldBeginCreateMakingOnSend, shouldOpenNextCreatePlanEditionOnModifySend, openNextSealedCreatePlanOnApp, beginCreateMakingOnApp, keepCreateExecuteOnApp } from '../../../lib/studio/createPlan.ts'
import { isEmptyStarterApp } from '../../../lib/studio/emptyStarter.ts'
import { isReplayExemptFromCreateQuota } from '../../../lib/studio/planCreateSendGate.ts'
import { usesOfficialStudioWriter } from '../../../lib/studio/createOffline.ts'
import { dispatchEmptyCreateSend, planEmptyCreateGates } from '../../../lib/studio/createLayout.ts'
import { classifyCreateSituation, prefsForStandaloneHtml, withCreatePrefsBlock } from '../../../lib/studio/createPrefs.ts'
import { createImHint, hasPrefsChoiceSnapshot, hasUserChatTurns, lastUserChatContent, paintStudioUserChat, dropLastMatchingUserChat, shouldPaintStudioSendUserChat } from '../../../lib/studio/createImTurns.ts'
import { acquireTaskKeepAlive, ensureTaskKeepAliveNotificationPermission, releaseTaskKeepAlive } from '../../../lib/taskKeepAlive'
import { STUDIO_AGENT_FOREGROUND_KIND } from '../../../lib/studioAgentIds.assembled.ts'
import { waitAfterPaint } from '../../../lib/studio/ideaFreezeDebug.ts'
import { isIdeaDiscussActive } from '../../../lib/studio/ideaDiscuss.ts'
import { getLocale } from '../../../lib/i18n/runtime.ts'
import { planStudioSend, shouldIgnoreStudioSend } from '../../../lib/studio/sendPlan'
import { enqueuePersistChain } from '../../../lib/studioPersist'
import { openSimpleHud } from '../../../lib/studioPanel'
import type { ChatMessage } from '../../../types'
import { enqueueCreateNote as appendCreateNote, shouldWrapCreateFillIterateAgentPrompt, takeCreateNotesFollowUp, shouldHoldCreateNoteFlush, wrapCreateFillIterateAgentPrompt } from '../../../lib/studio/createNoteQueue.ts'
import { appendNeedLoginPrompt, resolveHostAllowHeavy, liveHarnessTopicOpts } from './01-types.ts'

export function useStudioSend(scope: any) {

  const {
    hostRef,
    persist,
    liveAskRef,
    app,
    awaitingUser,
    setSendPending,
    stopEpochRef,
    busyRef,
    busy,
    answerAsk,
    nativeRunIdRef,
    liveAnswersRef,
    pendingHardForkAskRef,
    abortRef,
    pendingRedirectRef,
    createBriefDoneRef,
    startCreateBrief,
    host,
    createSpendOpenRef,
    ideaAbortRef,
    ideaBusyRef,
    setIdeaBusy,
    lastBriefRecapRef,
    skipCreatePrefsRef,
    createPrefsAnswersRef,
    createPrefsCustomsRef,
    setAutofixNote,
    previewFiles,
    liveFilesRef,
    firstGenUsableTipRef,
    firstGenUsableTipAppIdRef,
    runAgent,
    createNotesRef,
    setCreateNoteNoted,
    awaitingUserRef,
  } = scope

  const persistLiveApp = () => {
    const h = hostRef.current
    h.persistChain.current = enqueuePersistChain(
      h.persistChain.current,
      async () => {
        const stamped = await persist(h.appRef.current)
        h.appRef.current = keepCreateExecuteOnApp(h.appRef.current, stamped)
      },
    )
  }

  const persistStudioUserChatTurn = async (
    text: string,
    attachments?: ChatMessage['attachments'],
  ) => {
    const h = hostRef.current
    const painted = paintStudioUserChat(h.appRef.current, text, attachments)
    if (painted === h.appRef.current) return
    h.appRef.current = painted
    h.onAppChange(painted)
    try {
      const stamped = await persist(painted)
      h.appRef.current = keepCreateExecuteOnApp(h.appRef.current, stamped)
    } catch {
      /* in-memory turn still visible in the transcript */
    }
  }

  const prompting = useRef(false)
  const send = async (override?: {
    text?: string
    images?: PickedImage[]
    skipCustomWrap?: boolean
    asModify?: boolean
    skipBrief?: boolean
    skipUserMessage?: boolean
    asIdea?: boolean
  }) => {
    const h = hostRef.current
    const sendOwner = scope.planCountdownLease.key()
    const imagesIn = override?.images ?? h.draftImages
    const rawDraftIn = override?.text ?? h.draft
    const gatewayIntercept = await interceptStudioHttpGatewaySend({
      text: rawDraftIn,
      images: imagesIn.map((img) => ({
        dataUrl: img.dataUrl,
        name: img.name,
      })),
    })
    if (!scope.planCountdownLease.current(sendOwner)) return
    if (gatewayIntercept.draft) {
      void requestHttpGatewaySetup(gatewayIntercept.draft, 'presend')
    }
    const images = gatewayIntercept.draft
      ? imagesIn.filter((img) =>
          gatewayIntercept.images.some((kept) => kept.dataUrl === img.dataUrl),
        )
      : imagesIn
    const rawDraft = gatewayIntercept.draft
      ? gatewayIntercept.text
      : rawDraftIn
    if (
      gatewayIntercept.draft &&
      !rawDraft.trim() &&
      images.length === 0
    ) {
      h.setDraft('')
      h.setDraftImages([])
      h.setComposerError('')
      return
    }
    const live = liveAskRef.current || h.appRef.current.liveAsk
    const emptyFirstCreate =
      h.allowCreateOnboarding &&
      !override?.asModify &&
      isEmptyStarterApp(h.app.files)
    const gates = planEmptyCreateGates({
      asIdea: override?.asIdea,
      skipBrief: override?.skipBrief,
      skipCustomWrap: override?.skipCustomWrap,
      emptyFirstCreate,
    })
    const plan = planStudioSend({
      raw: rawDraft,
      imageCount: images.length,
      locale: getLocale() === 'en' ? 'en' : 'zh-CN',
      skipCustomWrap: gates.skipCustomWrap,
      asModify: override?.asModify,
      pickerCustomActive: h.pickerCustomActive,
      hasUserMessages: hasUserChatTurns(h.app.messages),
      forceAttachGuide: gates.attachGuide,
      skipGuide: gates.skipGuide,
      allowHeavy: resolveHostAllowHeavy(h, rawDraft),
      createGuidePhase: h.createGuidePhase,
      awaitingUser,
      hasPendingAsk: Boolean(h.appRef.current.pendingAsk?.question),
      hasPendingContinue: Boolean(h.appRef.current.pendingContinue),
    })
    if (shouldIgnoreStudioSend(plan)) {
      if (override?.skipUserMessage) {
        const rolled = dropLastMatchingUserChat(
          h.appRef.current,
          rawDraft.trim(),
        )
        if (rolled !== h.appRef.current) {
          h.appRef.current = rolled
          h.onAppChange(rolled)
        }
      }
      return
    }
    if (h.surface === 'app' && plan.kind === 'agent' && !busyRef.current &&
        !awaitingUser && !isReplayExemptFromCreateQuota(h.appRef.current) && h.onGoSettings) {
      const block = studioGenerationBlockReason(loadSettings())
      if (block) {
        if (prompting.current) return
        prompting.current = true
        try {
          if (override?.skipUserMessage) {
            const rolled = dropLastMatchingUserChat(h.appRef.current, rawDraft.trim())
            h.appRef.current = rolled
            h.onAppChange(rolled)
          }
          h.setDraft(rawDraft)
          h.setDraftImages(images)
          const login = block === 'need-login'
          const guide = aiGuidance()
          const prefix = login ? 'studio.login' : 'studio.connectGate'
          const go = await requestHostConfirm({
            title: h.tr(prefix + '.title'),
            body: h.tr(login ? 'studio.login.body' : guide.body),
            confirmLabel: h.tr(login ? 'studio.login.confirm' : guide.action),
          })
          if (!go || !scope.planCountdownLease.current(sendOwner)) return
          if (login) {
            await h.persistChain.current
            const current = await h.commitPendingIfNeeded(h.appRef.current)
            if (!scope.planCountdownLease.current(sendOwner)) return
            await prepareStudioLogin({
              appId: current.id, createdAt: current.createdAt, text: rawDraft, images,
              asModify: override?.asModify, asIdea: override?.asIdea,
              skipBrief: override?.skipBrief, skipCustomWrap: override?.skipCustomWrap,
            })
          }
          if (!scope.planCountdownLease.current(sendOwner) || !hostRef.current.sessionActive) {
            if (login) cancelStudioLogin()
            return
          }
          h.onGoSettings(login ? 'online-account' : guide.page)
        } catch (err) {
          console.error('Studio sign-in preparation', err)
          h.setComposerError(h.tr('studio.login.saveFailed'))
        } finally {
          prompting.current = false
        }
        return
      }
    }
    const shouldPaintUser = shouldPaintStudioSendUserChat({
      skipUserMessage: override?.skipUserMessage,
      asIdea: override?.asIdea,
      kind: plan.kind,
    })
    if (override?.skipUserMessage && plan.kind !== 'agent') {
      const rolled = dropLastMatchingUserChat(
        h.appRef.current,
        rawDraft.trim(),
      )
      if (rolled !== h.appRef.current) {
        h.appRef.current = rolled
        h.onAppChange(rolled)
      }
    }
    const typedDraftSnap = h.draft.trim()
    setSendPending(true)
    const sendAppId = h.appRef.current.id
    const sendEpoch = stopEpochRef.current
    const userStoppedSend = () => stopEpochRef.current !== sendEpoch
    let preparing: ReturnType<typeof acquireTaskKeepAlive> | undefined
    try {
    // Acquire while Android still sees the initiating tap. Waiting for paint,
    // persistence or a model lookup can move us outside the foreground window.
    if (plan.kind === 'agent' && !override?.asIdea && !busyRef.current && !awaitingUser) {
      if (scope.preparingRef.current) return
      preparing = scope.planCountdownLease.claim(sendOwner)
      if (!preparing) {
        if (!scope.planCountdownLease.requestPermission(sendOwner)) return
        let ownsRequest = false
        try {
          if (!document.hidden) await ensureTaskKeepAliveNotificationPermission()
        } finally {
          ownsRequest = scope.planCountdownLease.finishPermission(sendOwner)
        }
        if (!ownsRequest || userStoppedSend() || hostRef.current.appRef.current.id !== sendAppId ||
            scope.preparingRef.current) return
        preparing = acquireTaskKeepAlive(STUDIO_AGENT_FOREGROUND_KIND)
      }
      scope.preparingRef.current = preparing
    }
    const segmentDue = segmentCutIsDue(h.appRef.current, busyRef.current)
    const keepPainted = () => {
      if (segmentDue) persistLiveApp()
    }
    const hasLiveAsk = Boolean(
      live?.question || h.appRef.current.pendingAsk?.question,
    )
    h.setDraft('')
    h.setDraftImages([])
    h.setComposerError('')
    if (shouldPaintUser) {
      const painted = paintStudioUserChat(
        h.appRef.current,
        plan.display,
        images.length ? images : undefined,
      )
      if (painted !== h.appRef.current) {
        h.appRef.current = painted
        h.onAppChange(painted)
        if (!segmentDue) persistLiveApp()
      }
    } else if (override?.skipUserMessage && plan.kind === 'agent') {
      if (!segmentDue) persistLiveApp()
    }
    await waitAfterPaint()
    if (userStoppedSend()) {
      keepPainted()
      return
    }
    const bargeTier = resolveRunEffort(
      h.effortPreferenceRef.current,
      'app',
    )
    const bargeLive = resolveLiveStudioHarness({
      hostSurface: h.surface,
      app: h.app,
      ideaText: ideaTextFromStudioInputs({
        extra: rawDraft,
        draft: rawDraft,
        prefHints: h.getCreatePrefHints?.(),
        actionHints: h.getCreateActionHints?.(),
        ideaNotes: h.getCreateDraft?.()?.ideaNotes,
        topicTitle: h.getCreateDraft?.()?.topicTitle,
        app: h.app,
      }),
      ...liveHarnessTopicOpts(h),
      onDeviceModelId: resolveStudioRunModel(loadSettings(), bargeTier),
    })
    const bargeResolved = resolveStudioHarness({
      surface: bargeLive.decision.surface,
      studioHarnessId: h.app.studioHarnessId,
      onDeviceModelId: resolveStudioRunModel(loadSettings(), bargeTier),
    })
    const bargeEnabled = readAbsorbFlagsForPack(
      bargeResolved.ok ? bargeResolved.pack.id : undefined,
    ).barge
    let busyAction = planBusyComposerAction({
      busy,
      draft: rawDraft,
      hasLiveAsk,
      bargeEnabled,
    })
    if (busyAction === 'classify') {
      const bargeKind = await classifyBusyBarge({
        draft: rawDraft,
        createSessionAppId: h.app.id,
      })
      if (userStoppedSend()) {
      keepPainted()
      return
    }
      busyAction = planBusyComposerAction({
        busy,
        draft: rawDraft,
        hasLiveAsk,
        bargeKind,
        bargeEnabled,
      })
    }
    if (busyAction === 'live-answer' || plan.kind === 'ask') {
      const display = rawDraft.trim() || h.tr('studio.ask.continueHint')
      h.setDraft('')
      h.setDraftImages([])
      await answerAsk(display)
      return
    }
    if (busyAction === 'supplement') {
      const display = plan.display || rawDraft.trim()
      await persistStudioUserChatTurn(display)
      const nativeId =
        nativeRunIdRef.current ||
        ownStudioLeaseNativeRunId(readStudioRunLease(), h.appRef.current.id)
      if (nativeId && scope.studioBackend.available) {
        injectStudioAgentLive(nativeId, display)
      } else {
        liveAnswersRef.current.push({
          question: getLocale() === 'en' ? 'Addendum' : '补充',
          answer: display,
        })
      }
      const sessionId = h.appRef.current.harnessSession?.id
      if (sessionId && !nativeId) {
        void appendAgentEvent(sessionId, 'live_inject', { kind: 'supplement' })
      }
      h.setDraft('')
      h.setDraftImages([])
      h.setComposerError('')
      return
    }
    if (busyAction === 'hard_fork') {
      const display = plan.display || rawDraft.trim()
      await persistStudioUserChatTurn(display)
      pendingHardForkAskRef.current = {
        question: display,
        options:
          getLocale() === 'en'
            ? ['Follow the new direction', 'Finish this pass first']
            : ['按新的做', '先做完这轮'],
      }
      const sessionId = h.appRef.current.harnessSession?.id
      if (sessionId && !scope.studioBackend.available) {
        void appendAgentEvent(sessionId, 'redirect', { kind: 'hard_fork' })
      }
      h.setDraft('')
      h.setDraftImages([])
      h.setComposerError('')
      abortRef.current?.abort()
      return
    }
    if (busyAction === 'stop' || busyAction === 'redirect') {
      if (busyAction === 'redirect') {
        await persistStudioUserChatTurn(
          plan.display,
          images.length ? images : undefined,
        )
        const sessionId = h.appRef.current.harnessSession?.id
        if (sessionId && !scope.studioBackend.available) {
          void appendAgentEvent(sessionId, 'redirect', { kind: 'redirect' })
        }
      }
      pendingRedirectRef.current = {
        display: plan.display,
        agentUserPrompt: `${studioRedirectAgentPrefix(
          getLocale() === 'en' ? 'en' : 'zh-CN',
        )}\n${plan.display}`,
        images,
      }
      h.setDraft('')
      h.setDraftImages([])
      h.setComposerError('')
      abortRef.current?.abort()
      return
    }
    const { text, display, attachGuide, agentUserPrompt, phaseAtSend } = plan
    const emptyCreate =
      plan.kind === 'agent' &&
      h.allowCreateOnboarding &&
      !override?.asModify &&
      isEmptyStarterApp(h.app.files)
    if (userStoppedSend()) {
      keepPainted()
      return
    }
    const createGate = dispatchEmptyCreateSend({
      emptyCreate,
      skipBrief: gates.skipBrief,
      briefDone: createBriefDoneRef.current,
      onBrief: () => {
        if (userStoppedSend()) {
      keepPainted()
      return
    }
        void startCreateBrief({ text, images })
      },
      onAgent: () => {},
    })
    if (createGate === 'brief') {
      return
    }
    if (override?.asIdea) {
      if (userStoppedSend()) {
      keepPainted()
      return
    }
      void requireSessionActions(host.pluginHost).startIdea(display, typedDraftSnap)
      return
    }
    if (
      emptyCreate &&
      !isReplayExemptFromCreateQuota(h.appRef.current) &&
      usesOfficialStudioWriter(loadSettings())
    ) {
      createSpendOpenRef.current = true
    }
    ideaAbortRef.current?.abort()
    ideaAbortRef.current = null
    ideaBusyRef.current = false
    setIdeaBusy(false)
    if (plan.kind === 'agent' && !override?.asIdea) {
      const discussing = isIdeaDiscussActive({
        files: h.app.files,
        messages: h.appRef.current.messages,
      })
      if (
        shouldOpenNextCreatePlanEditionOnModifySend({
          asModify: override?.asModify,
          createPlan: h.appRef.current.createPlan,
        })
      ) {
        const opened = openNextSealedCreatePlanOnApp(h.appRef.current)
        if (opened !== h.appRef.current) {
          h.appRef.current = opened
          h.onAppChange(opened)
          persistLiveApp()
        }
      }
      if (
        shouldBeginCreateMakingOnSend({
          emptyStarter: emptyCreate,
          createPlan: h.appRef.current.createPlan,
          ideaDiscussActive: discussing,
          asIdea: override?.asIdea,
          asModify: override?.asModify,
        })
      ) {
        const started = beginCreateMakingOnApp(h.appRef.current, text)
        if (started !== h.appRef.current) {
          h.appRef.current = started
          h.onAppChange(started)
          persistLiveApp()
        }
      } else if (!discussing) {
        const seeded = seedCreatePlanOnApp(h.appRef.current, {
          text,
          recap: lastBriefRecapRef.current,
        })
        if (seeded !== h.appRef.current) {
          h.appRef.current = seeded
          h.onAppChange(seeded)
        }
      }
    }
    if (emptyCreate && !skipCreatePrefsRef.current && gates.injectEmptyPrefs) {
      const draft = h.getCreateDraft?.()
      skipCreatePrefsRef.current = true
      createPrefsAnswersRef.current = { ...draft?.answers }
      createPrefsCustomsRef.current = { ...draft?.customs }
    }
    h.setDraft('')
    h.setDraftImages([])
    h.setComposerError('')
    h.setPromptFilledHint(false)
    setAutofixNote('')
    if (!override?.skipUserMessage && plan.kind === 'agent') {
      const painted = paintStudioUserChat(
        h.appRef.current,
        display,
        images.length ? images : undefined,
      )
      if (painted !== h.appRef.current) {
        h.appRef.current = painted
        h.onAppChange(painted)
      }
    }
    if (phaseAtSend === 'awaitSend' || phaseAtSend === 'pickExample') {
      h.onCreateGuideSent?.()
    }
    if (h.panelStateRef.current.panel === 'stowed') {
      h.setPanelState((prev) => openSimpleHud(prev))
    } else {
      h.shrinkPanelToHud()
    }
    try {
      const prefAnswers = createPrefsAnswersRef.current
      const prefCustoms = createPrefsCustomsRef.current
      createPrefsAnswersRef.current = undefined
      createPrefsCustomsRef.current = undefined
      skipCreatePrefsRef.current = false
      const draft = h.getCreateDraft?.()
      const situation = classifyCreateSituation(text, {
        form: prefAnswers?.form ?? draft?.answers.form,
        domain: draft?.categoryId,
      })
      const injectPrefs =
        !override?.asIdea &&
        (Boolean(prefAnswers) || gates.injectEmptyPrefs) &&
        !hasPrefsChoiceSnapshot(h.appRef.current.messages)
      const prefsTier = resolveRunEffort(
        h.effortPreferenceRef.current,
        'app',
      )
      const prefsSettings = loadSettings()
      const prefsLocal = settingsForLocalAppCreate({
        settings: prefsSettings,
        writeTier: prefsTier,
      })
      const runModel =
        prefsLocal?.model ?? resolveStudioRunModel(prefsSettings, prefsTier)
      const prefs = isMinicpmOnDeviceModel(runModel)
        ? prefsForStandaloneHtml(situation, prefAnswers ?? draft?.answers)
        : { situation, overrides: prefAnswers }
      const sendLocale = getLocale() === 'en' ? 'en' : 'zh-CN'
      let promptForAgent = injectPrefs
        ? withCreatePrefsBlock(
            agentUserPrompt,
            prefs.situation,
            prefs.overrides,
            prefCustoms,
            draft?.categoryLabel
              ? {
                  category: draft.categoryLabel,
                  topic: draft.topicLabel,
                }
              : undefined,
            sendLocale,
          )
        : agentUserPrompt
      const shippedFiles =
        previewFiles ?? liveFilesRef.current ?? h.appRef.current.files
      if (
        shouldWrapCreateFillIterateAgentPrompt({
          agentUserPrompt: promptForAgent,
          createPlanConfirmed: isCreatePlanConfirmed(h.appRef.current.createPlan),
          hasShippedFiles: !isEmptyStarterApp(shippedFiles),
          attachGuide,
          skipUserMessage: override?.skipUserMessage,
        })
      ) {
        promptForAgent = wrapCreateFillIterateAgentPrompt(display, sendLocale)
      }
      if (userStoppedSend()) {
      keepPainted()
      return
    }
      if (attachGuide && !phaseAtSend) {
        firstGenUsableTipRef.current = true
        firstGenUsableTipAppIdRef.current = h.appRef.current.id
      }
      const { ok } = await runAgent(display, h.appRef.current, images, {
        skipUserMessage: override?.skipUserMessage,
        agentUserPrompt: promptForAgent,
        preparing,
      })
      if (
        shouldAdvanceCreateGuideModify({
          phaseAtSend,
          runOk: ok,
        })
      ) {
        h.onCreateGuideModifyNext?.()
      } else if (phaseAtSend === 'suggestModify' && !ok) {
        h.setDraft(text)
        h.setDraftImages(images)
      }
    } catch (err) {
      // Need-login / ApiConfigError throw before the agent loop try/catch.
      if (isStudioNeedLoginError(err)) {
        const loginMsg = appendNeedLoginPrompt(h)
        if (loginMsg) void h.appendTranscript(loginMsg)
      } else {
        const parts = recordAndSoftParts(err, {
          kind: 'agent_loop',
          appId: h.app.id,
          appName: h.app.name,
          tags: ['agent-send', 'create-path'],
          record: !(err instanceof ApiConfigError),
        })
        if (!alreadyHasSoftError(h.app.messages, parts.message)) {
          void h.appendTranscript(
            createImHint(
              parts.message,
              parts.detail ? { detail: parts.detail } : undefined,
            ),
          )
        }
        h.setError(parts.message, parts.detail)
      }
      if (phaseAtSend === 'suggestModify') {
        h.setDraft(text)
        h.setDraftImages(images)
      }
    } finally {
      // Success or thrown failure: leave awaitBuild so Skip / modify UI is reachable.
      if (
        phaseAtSend === 'awaitSend' ||
        phaseAtSend === 'pickExample' ||
        phaseAtSend === 'awaitBuild'
      ) {
        h.onCreateGuideBuildDone?.()
      }
    }
    } finally {
      // Covers cancellation and early returns before the run adopts the lease.
      releaseTaskKeepAlive(preparing)
      if (scope.preparingRef.current === preparing) scope.preparingRef.current = null
      setSendPending(false)
    }
  }

  useEffect(() => {
    if (busy || !host.sessionActive) return
    const resumed = consumeStudioRequest(app.id, app.createdAt)
    if (resumed) {
      const gate = planCreateSendGate({
        official: usesOfficialStudioWriter(loadSettings()),
        snapshot: readPointsGate('create'),
      })
      if (gate.blocked || !getCloudSessionToken()) {
        host.setDraft(resumed.text)
        host.setDraftImages(resumed.images)
      } else {
        void send(resumed)
      }
      return
    }
    const text = peekShareAutoSubmit(app.id)
    if (!text) return
    const sent = lastUserChatContent(app.messages)
    if (sent.trim() === text) {
      clearShareAutoSubmit(app.id)
      return
    }
    // One-shot: consume before sending so a re-run of this effect cannot send the seed again.
    consumeShareAutoSubmit(app.id)
    void send({ text, skipCustomWrap: true })
  }, [
    app.id,
    app.messages,
    busy,
    host.sessionActive,
  ])

  useEffect(() => {
    if (!host.sessionActive || busy || !getCloudSessionToken()) return
    let active = true
    void recoverStudioDraft(app.id, app.createdAt).then(saved => {
      const h = hostRef.current
      if (!active || !saved || h.draft || h.draftImages.length) return
      h.setDraft(saved.request.text)
      h.setDraftImages(saved.request.images)
      saved.acknowledge()
    }).catch(err => console.error('Studio draft recovery', err))
    return () => { active = false }
  }, [app.id, app.createdAt, busy, host.sessionActive])

  const enqueueCreateNote = useCallback((text: string) => {
    createNotesRef.current = appendCreateNote(createNotesRef.current, text)
    if (!createNotesRef.current.length) return
    setCreateNoteNoted(true)
    if (
      shouldHoldCreateNoteFlush({
        busy: busyRef.current,
        awaitingUser: awaitingUserRef.current,
      })
    ) {
      return
    }
    const { followUp, remaining } = takeCreateNotesFollowUp(
      createNotesRef.current,
    )
    createNotesRef.current = remaining
    if (!followUp) return
    void send({
      text: followUp,
      skipCustomWrap: true,
      skipBrief: true,
    })
  }, [])

  return { send, persistLiveApp, enqueueCreateNote }
}
