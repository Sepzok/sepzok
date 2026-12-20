import { scheduleGroomLlmTraces } from '../../../lib/llm/agentEventLog.ts'
import {
  ideaCapabilityIdsFromDraft,
  ideaGenerationCapabilityLabels,
} from '../../../lib/createGuide/ideaCapabilities.ts'
import { setAgentLlmLivePreview } from '../../../lib/agent/llmLivePreview.ts'
import { lastUsefulAssistantText, resolveContinueUserPrompt, synthesizePendingContinue } from '../../../lib/agent/continueResume'
import { historyForStudioRun } from '../../../lib/chatTimeline/history.ts'
import { appWithoutOptimisticSend, cutStudioSegmentIfDue } from '../../../lib/chatTimeline/sendCut.ts'
import type { AgentEvent } from '../../../lib/agent/loop'
import { hydrateListedApp, releaseCachedFileBodies } from '../../../lib/db.ts'
import { injectHostSpace } from '../../../lib/capability/context.ts'
import { STUDIO_AGENT_FOREGROUND_KIND } from '../../../lib/studioAgentIds.assembled.ts'
import { HOST_SPACES } from '../../../lib/capability/hostPlugins.ts'
import type { StudioHarnessFacade } from '../../../lib/studio/studioHarnessTypes.ts'
import { isStudioOnDeviceModel } from '../../../lib/llm/ondevice/catalog.ts'
import { settingsForLocalAppCreate } from '../../../lib/studio/createOffline.ts'
import { ensureProductRemixReplayForApp } from '../../../lib/studio/createReplay.ts'
import { withResolvedModel } from '../../../lib/llm/resolveEffortModel.ts'
import { requestStudioLiveLimitConfirm } from '../../../components/StudioLiveLimitHost'
import { resolveStudioLiveLimitGate } from '../../../lib/studio/session.ts'
import { abortStudioAgentNative, followStudioAgentNative, resumeStudioAgentAsk } from '../../../lib/studioAgentNative'
import { applyStudioAgentEvent } from '../../../lib/studio/applyAgentEvent.ts'
import { readStudioRunLease, writeStudioRunLease } from '../../../lib/studioRunLease'
import { ownStudioLeaseNativeRunId } from '../../../lib/studioRunResume'
import { acquireHostDeviceWake, releaseHostDeviceWake } from '../../../lib/deviceHost'
import { acquireTaskKeepAlive, ensureTaskKeepAliveNotificationPermission, releaseTaskKeepAlive, updateTaskKeepAlive } from '../../../lib/taskKeepAlive'
import { studioKeepAliveUpdateMeta } from '../../../lib/studioKeepAliveNotify'
import { resolveRunEffort } from '../../../lib/agent/effortTier'
import { presentFirstSuccessModifyTip, shouldOfferFirstSuccessModifyTip } from '../../../lib/studio/firstSuccessModifyTip'
import { newMsg } from '../studioChatHelpers'
import { sessionIdentityFromDispatch } from '../../../lib/llm/sessionInspector.ts'
import { buildSessionDiagnostics } from '../../../lib/llm/sessionDiagnostics.ts'
import { ideaTextFromStudioInputs, resolveLiveStudioHarness } from '../../../lib/studio/liveHarness.ts'
import type { StudioHarnessRunSnapshot } from '../../../lib/studio/harnessRun.ts'
import { loadSettings } from '../../../lib/settings'
import { stampCreatePrompt } from '../../../lib/studio/createPrompt.ts'
import { keepCreateExecuteOnApp } from '../../../lib/studio/createPlan.ts'
import { syncUsablePlanOntoEmptyStarter } from '../../../lib/studio/planSync.ts'
import { isEmptyStarterApp } from '../../../lib/studio/emptyStarter.ts'
import { noteCreateBuilt, noteCreateRunStart } from '../../../lib/studio/createProbe.ts'
import { collectIdeaUserNotes, paintStudioUserChat, shouldAppendUserChat } from '../../../lib/studio/createImTurns.ts'
import { sparkDirectionPicks } from '../../../lib/createGuide/brainstormKeywords.ts'
import { markFirstRunMade } from '../../../lib/firstRun/state.ts'
import { ensureStudioHarnessPointer } from '../../../lib/harness'
import { adoptDiskBodiesOntoUnhydrated, resolveStudioRunBase } from '../../../lib/studioPersist'
import { hudBusyMainKey } from '../../../lib/studioHudPlain'
import { PHASE_PROGRESS_ANCHORS, softProgressPercent } from '../../../lib/studioWaitProgress'
import type { ChatMessage, PocketApp } from '../../../types'
import { resolveHostAllowHeavy, ideaExclusionsForHost, liveHarnessTopicOpts } from './01-types.ts'
import { createEventPorts } from './02-buildEventPorts.ts'

import { spreadSurfaceAllowOpt } from '../../../lib/studio/surfaceAllowance.ts'
import { setStudioAgentRunCtx, studioAgentRunCtx } from './studioAgentRunCtx.ts'
import { applyStudioAgentRunSuccess } from './applyStudioAgentRunSuccess.ts'
import { handleStudioAgentRunCatch } from './handleStudioAgentRunCatch.ts'
import { runStudioAgentRunFinally } from './runStudioAgentRunFinally.ts'

export async function executeStudioAgentRun(
  scope: any,
  userContent: string,
  baseApp: PocketApp,
  attachments?: ChatMessage['attachments'],
  opts?: {
    preparing?: import('../../../lib/taskKeepAlive').TaskKeepAliveHandle
    agentUserPrompt?: string
    nativeResume?: boolean
    skipUserMessage?: boolean
    userMessageDetail?: string
  },
): Promise<{ ok: boolean }> {
  const {
    hostRef,
    busyRef,
    autofixBusy,
    dismissedAutofixClusterRef,
    stopEpochRef,
    abortRef,
    nativeRunIdRef,
    firstCreateBusyRef,
    setBusy,
    setAwaitingUser,
    setAgentTurn,
    setActiveEstTurns,
    setHudPhase,
    setSoftProgress,
    softProgressRef,
    setWaitElapsedMs,
    setWaitEta,
    setBgTipVisible,
    busyStartedAtRef,
    phaseStartedAtRef,
    phaseForProgressRef,
    wasHiddenWhileBusyRef,
    setPreviewFiles,
    setPreviewEntry,
    liveFilesRef,
    liveEntryRef,
    liveTaskBriefRef,
    liveMetaRef,
    autoChatCollapsedRef,
    keepAliveRef,
    setKeepAliveActive,
    liveAnswersRef,
    setLiveAsk,
    nativeFollowActiveRef,
    createSpendOpenRef,
    setReloadToken,
    setRuntimeErrors,
    setAutofixPass,
    setAutofixNote,
    pendingRedirectRef,
    liveAskRef,
    pendingHardForkAskRef,
    pendingCreatePlanSubmitRef,
    pendingContinueMakingRef,
    createNotesRef,
    lockMakeFollowUp,
    writeFirstAwaitingRevisionRef,
    makeFollowUpSentRevisionRef,
    layoutRescueRevisionRef,
    awaitingUserRef,
    firstGenUsableTipRef,
    firstGenUsableTipAppIdRef,
  } = scope
  const runEpoch = stopEpochRef.current
  const buildEventPorts = () => createEventPorts(scope)

    const {
      tr,
      persist,
      commitPendingIfNeeded,
      persistChain,
      appRef,
      openAskPanel,
      stowCurrentPanel,
      setNameDraft,
      setError,
      setActiveEffortTier,
      onAppChange,
      effortPreferenceRef,
      panelStateRef,
    } = hostRef.current
    if (!opts?.nativeResume) {
      const live = resolveStudioRunBase(baseApp, appRef.current)
      const prior = appWithoutOptimisticSend(live, userContent)
      const cut = await cutStudioSegmentIfDue(prior, {
        running: busyRef.current,
      })
      if (cut !== prior) {
        const restored =
          prior === live
            ? cut
            : paintStudioUserChat(cut, userContent, attachments)
        appRef.current = restored
        onAppChange(restored)
      }
    }
    if (!opts?.skipUserMessage && !opts?.nativeResume) {
      const live = resolveStudioRunBase(baseApp, appRef.current)
      const painted = paintStudioUserChat(live, userContent, attachments)
      if (painted !== live) {
        appRef.current = painted
        onAppChange(painted)
      }
    }
    const settings = loadSettings()
    const draft = hostRef.current.getCreateDraft?.()
    const ideaText = ideaTextFromStudioInputs({
      extra: userContent,
      draft: hostRef.current.draft,
      prefHints: hostRef.current.getCreatePrefHints?.(),
      actionHints: hostRef.current.getCreateActionHints?.(),
      ideaNotes: draft?.ideaNotes,
      topicTitle: draft?.topicTitle,
      topicCustom: draft?.topicCustom,
      categoryCustom: draft?.categoryCustom,
      topicLabel: draft?.topicLabel,
      categoryLabel: draft?.categoryLabel,
      answers: Object.values(draft?.answers || {}),
      app: appRef.current,
    })
    const liveHarness = resolveLiveStudioHarness({
      hostSurface: hostRef.current.surface,
      app: appRef.current,
      ideaText,
      ...liveHarnessTopicOpts(hostRef.current),
    })
    let surface = liveHarness.decision.surface
    let harnessSnap: StudioHarnessRunSnapshot | null = liveHarness.snapshot
    const runMode =
      surface === 'skin' ||
      surface === 'scene' ||
      surface === 'app'
        ? surface
        : 'app'
    // An unfinished 做同款 app re-arms its recording here, so settings below see it bound.
    await ensureProductRemixReplayForApp(appRef.current)
    const agentSettings = hostRef.current.resolveAgentSettings(settings)
    if (!autofixBusy.current) {
      dismissedAutofixClusterRef.current = ''
    }
    const liveLimit = resolveStudioLiveLimitGate({
      reason: 'run',
      appId: baseApp.id,
    })
    if (liveLimit.needed) {
      const ok = await requestStudioLiveLimitConfirm({
        projected: liveLimit.projected,
        limit: liveLimit.limit,
        reason: liveLimit.reason,
      })
      if (!ok || stopEpochRef.current !== runEpoch) return { ok: false }
    }
    if (stopEpochRef.current !== runEpoch) return { ok: false }
    abortRef.current?.abort()
    if (!opts?.nativeResume) {
      const alive = nativeRunIdRef.current
      const leased = ownStudioLeaseNativeRunId(
        readStudioRunLease(),
        baseApp.id,
      )
      if (alive) abortStudioAgentNative(alive)
      if (leased && leased !== alive) abortStudioAgentNative(leased)
      nativeRunIdRef.current = null
    }
    const controller = new AbortController()
    abortRef.current = controller
    // Flush may hang if putApp re-entered getApp; do not block the agent run.
    await Promise.race([
      persistChain.current.catch(() => {}),
      new Promise<void>((resolve) => {
        setTimeout(resolve, 2500)
      }),
    ])
    persistChain.current = Promise.resolve()
    if (stopEpochRef.current !== runEpoch || controller.signal.aborted) {
      if (abortRef.current === controller) abortRef.current = null
      return { ok: false }
    }
    firstCreateBusyRef.current =
      hostRef.current.allowCreateOnboarding && isEmptyStarterApp(baseApp.files)
    if (isEmptyStarterApp(baseApp.files)) noteCreateRunStart(baseApp.id)
    setBusy(true)
    setAgentLlmLivePreview('')
    setAwaitingUser(false)
    setError('')
    setAgentTurn(0)
    setActiveEstTurns(null)
    setHudPhase('thinking')
    setSoftProgress(0)
    softProgressRef.current = 0
    setWaitElapsedMs(0)
    setWaitEta(null)
    setBgTipVisible(false)
    busyStartedAtRef.current = Date.now()
    phaseStartedAtRef.current = Date.now()
    phaseForProgressRef.current = 'thinking'
    wasHiddenWhileBusyRef.current = false
    setPreviewFiles(null)
    setPreviewEntry(null)
    liveFilesRef.current = null
    liveEntryRef.current = null
    liveTaskBriefRef.current = appRef.current.taskBrief
    liveMetaRef.current = {}
    autoChatCollapsedRef.current = false
    if (!opts?.preparing) await ensureTaskKeepAliveNotificationPermission()
    if (controller.signal.aborted || stopEpochRef.current !== runEpoch) {
      if (abortRef.current === controller) {
        busyStartedAtRef.current = null
        setBusy(false)
        releaseHostDeviceWake()
      }
      return { ok: false }
    }
    if (scope.preparingRef.current === opts?.preparing) scope.preparingRef.current = null
    releaseTaskKeepAlive(keepAliveRef.current)
    const initialMeta = studioKeepAliveUpdateMeta({
      awaitingUser: false,
      hudLine: tr(hudBusyMainKey('thinking', null)),
      waitEtaLabel: '',
      progressPercent: softProgressPercent(PHASE_PROGRESS_ANCHORS.thinking),
    })
    if (opts?.preparing?.token && !opts.preparing.released) {
      keepAliveRef.current = opts.preparing
      updateTaskKeepAlive(opts.preparing, initialMeta)
    } else {
      keepAliveRef.current = acquireTaskKeepAlive(STUDIO_AGENT_FOREGROUND_KIND, initialMeta)
    }
    setKeepAliveActive(Boolean(keepAliveRef.current.token))
    await acquireHostDeviceWake()

    let latestBase = syncUsablePlanOntoEmptyStarter(
      resolveStudioRunBase(baseApp, appRef.current),
    )
    if (
      !latestBase.createPending &&
      Object.keys(latestBase.files || {}).length === 0
    ) {
      const full = await hydrateListedApp(latestBase)
      if (full && Object.keys(full.files || {}).length > 0) {
        latestBase = adoptDiskBodiesOntoUnhydrated(latestBase, full)
        appRef.current = latestBase
        onAppChange(latestBase)
      }
    }
    const prevLease = readStudioRunLease()
    const leaseForApp =
      prevLease?.appId === latestBase.id ? prevLease : null
    const priorContinue = synthesizePendingContinue({
      pending: latestBase.pendingContinue ?? null,
      messages: latestBase.messages,
      leaseLastUserPrompt: leaseForApp?.lastUserPrompt,
      taskBrief: latestBase.taskBrief ?? leaseForApp?.taskBrief ?? null,
    })
    const agentUserPrompt = opts?.agentUserPrompt ?? userContent
    const historyForRun = historyForStudioRun({
      messages: latestBase.messages,
      pendingSegmentSeed: latestBase.pendingSegmentSeed ?? null,
      leaseLastUserPrompt: leaseForApp?.lastUserPrompt,
      taskBrief: latestBase.taskBrief ?? leaseForApp?.taskBrief ?? null,
      lastAssistant:
        lastUsefulAssistantText(latestBase.messages) ||
        priorContinue.lastAssistant,
      files: latestBase.files,
      entry: latestBase.entry || 'index.html',
      emptyStarter: isEmptyStarterApp(latestBase.files),
    })
    if (latestBase.pendingSegmentSeed) {
      latestBase = { ...latestBase, pendingSegmentSeed: null }
      if (appRef.current.pendingSegmentSeed) {
        appRef.current = { ...appRef.current, pendingSegmentSeed: null }
        onAppChange(appRef.current)
      }
    }
    writeStudioRunLease({
      appId: latestBase.id,
      startedAt: Date.now(),
      lastUserPrompt: resolveContinueUserPrompt(
        userContent,
        priorContinue,
        latestBase.messages,
      ),
      taskBrief: latestBase.taskBrief ?? null,
    })
    const capturedBase = stampCreatePrompt(latestBase, userContent)
    liveAnswersRef.current = []
    setLiveAsk(null)
    const skipUser =
      Boolean(opts?.skipUserMessage) ||
      !shouldAppendUserChat(latestBase.messages, userContent)
    const withUser: PocketApp = {
      ...capturedBase,
      pendingAsk: null,
      pendingContinue: null,
      liveAsk: null,
      messages: skipUser
        ? latestBase.messages
        : [
            ...latestBase.messages,
            newMsg('user', userContent, {
              attachments: attachments?.length ? attachments : undefined,
              detail: opts?.userMessageDetail?.trim() || undefined,
            }),
          ],
    }
    // First send commits pending blank creates to IndexedDB.
    const stampedUser = await commitPendingIfNeeded(withUser)
    const harnessPointer = ensureStudioHarnessPointer(stampedUser.harnessSession)
    const readyUser =
      stampedUser.harnessSession?.id === harnessPointer.id
        ? stampedUser
        : { ...stampedUser, harnessSession: harnessPointer }
    // Do not wait for React: status/tool appends must see the user message.
    appRef.current = readyUser
    const nativePersistOpts = scope.studioBackend.available
      ? { preserveDiskFiles: true as const }
      : undefined
    try {
      const pinned = await persist(readyUser, nativePersistOpts)
      appRef.current = keepCreateExecuteOnApp(appRef.current, pinned)
    } catch {
      /* in-memory pointer still keys this run's sidecar */
    }

    let runCompletedOk = false
      let earlyReturn: { ok: boolean } | null = null
    let nativeAwaiting = false
    let pausedForAsk = false
    let chainedRun = false
    let promoFinished = false

    const onEvent = (event: AgentEvent) => {
      applyStudioAgentEvent(event, buildEventPorts())
    }

    let runEffortKey: string = effortPreferenceRef.current || 'standard'
    try {
      if (controller.signal.aborted || stopEpochRef.current !== runEpoch) {
        throw new DOMException('Aborted', 'AbortError')
      }
      const preference = effortPreferenceRef.current
      const runTier = resolveRunEffort(preference, runMode)
      runEffortKey = runTier
      const local = settingsForLocalAppCreate({
        settings: agentSettings,
        writeTier: runTier,
      })
      const runSettings = local ?? withResolvedModel(agentSettings, runTier)
      const runModel = runSettings.model
      const refreshedHarness = resolveLiveStudioHarness({
        hostSurface: hostRef.current.surface,
        app: appRef.current,
        ideaText,
        ...liveHarnessTopicOpts(hostRef.current),
        onDeviceModelId: runModel,
        onDevice4b: isStudioOnDeviceModel(runModel),
        prev: harnessSnap,
      })
      surface = refreshedHarness.decision.surface
      harnessSnap = refreshedHarness.snapshot
      const runIdentity = sessionIdentityFromDispatch(appRef.current, {
        model: runSettings.model,
        providerId: runSettings.effortBindings?.[runTier]?.providerId,
      })
      appRef.current = {
        ...appRef.current,
        ...runIdentity,
        sessionDiagnostics: buildSessionDiagnostics({
          prev: appRef.current.sessionDiagnostics,
          messages: appRef.current.messages,
          pendingContinue: appRef.current.pendingContinue,
          pendingAsk: appRef.current.pendingAsk,
          taskBrief: appRef.current.taskBrief ?? null,
          harness: harnessSnap,
        }),
      }
      try {
        const identityPinned = await persist(appRef.current, nativePersistOpts)
        appRef.current = keepCreateExecuteOnApp(appRef.current, identityPinned)
      } catch {
        /* in-memory stamp still keys session details if persist fails */
      }
      setActiveEffortTier(runTier)
      setActiveEstTurns(null)

      const harness = injectHostSpace<StudioHarnessFacade>(
        HOST_SPACES.studioHarness,
      )
      if (!harness?.run) {
        throw new Error(tr('settings.studioHarness.unavailable'))
      }
      const nativeResumeId =
        opts?.nativeResume && scope.studioBackend.available
          ? nativeRunIdRef.current ||
            ownStudioLeaseNativeRunId(readStudioRunLease(), withUser.id) ||
            ''
          : ''
      if (nativeResumeId) {
        resumeStudioAgentAsk(nativeResumeId, agentUserPrompt)
      }
      const markNativeFollow = scope.studioBackend.available
      if (markNativeFollow) nativeFollowActiveRef.current = true
      let result
      try {
        result = nativeResumeId
        ? await followStudioAgentNative({
            runId: nativeResumeId,
            signal: controller.signal,
            onEvent,
            afterSeq: readStudioRunLease()?.lastAppliedSeq ?? 0,
          })
        : await harness.run({
        surface,
        studioHarnessId: withUser.studioHarnessId,
        onDevice4b: isStudioOnDeviceModel(runModel),
        onDeviceModelId: runModel,
        settings: runSettings,
        userPrompt: agentUserPrompt,
        history: historyForRun,
        attachments: attachments?.length ? attachments : undefined,
        files: withUser.files,
        meta: {
          name: withUser.name,
          nameIsAutomatic: withUser.nameIsAutomatic,
          description: withUser.description,
          entry: withUser.entry || 'index.html',
          acceptShare: withUser.acceptShare,
          acceptScan: withUser.acceptScan,
          acceptKeyboard: withUser.acceptKeyboard,
          quickActions: withUser.quickActions,
          packageKey: withUser.packageKey,
          packageVersion: withUser.packageVersion,
          binding: withUser.binding,
          ports: withUser.ports,
          homeWidget: withUser.homeWidget,
          recordContractVersion: withUser.recordContractVersion,
          recordDeclaration: withUser.recordDeclaration,
          requestedCapabilities: withUser.requestedCapabilities,
          preferredOrientation: withUser.preferredOrientation,
          category: withUser.category,
          icon: withUser.icon,
          taskBrief: withUser.taskBrief,
          createPlan: withUser.createPlan,
          createIdeaHint: (() => {
            const draft = hostRef.current.getCreateDraft?.()
            const prefHints = hostRef.current.getCreatePrefHints?.()?.trim()
            const actionHints = hostRef.current.getCreateActionHints?.()?.trim()
            const prior = ideaExclusionsForHost(hostRef.current, latestBase.messages)
            const historyNotes = collectIdeaUserNotes(latestBase.messages)
            if (
              !draft &&
              !prefHints &&
              !actionHints &&
              !prior.titles.length &&
              !prior.goals.length &&
              !historyNotes.length
            ) {
              return undefined
            }
            return {
              categoryId: draft?.categoryId ?? undefined,
              topicId: draft?.topicId ?? undefined,
              categoryIds: draft?.categoryIds,
              topicIds: draft?.topicIds,
              capabilityIds: ideaCapabilityIdsFromDraft({
                capabilityIds: draft?.capabilityIds,
              }),
              capabilityLabels: ideaGenerationCapabilityLabels(
                draft?.capabilityIds,
              ),
              invokeActionKeys: draft?.invokeActionKeys,
              ideaNotes: draft?.ideaNotes,
              sparkPicks: sparkDirectionPicks({
                sparkPicks: draft?.sparkPicks,
                mixes: hostRef.current.getInspireMixes?.() ?? [],
              }),
              allowHeavy: resolveHostAllowHeavy(
                hostRef.current,
                draft?.ideaNotes,
              )
                ? true
                : undefined,
              ...spreadSurfaceAllowOpt(hostRef.current.surfaceAllow),
              categoryCustom: draft?.categoryCustom,
              topicCustom: draft?.topicCustom,
              excludeTitles: prior.titles.length ? prior.titles : undefined,
              excludeGoals: prior.goals.length ? prior.goals : undefined,
              freshnessPriorCount: prior.freshnessPriorCount,
              historyNotes: historyNotes.length ? historyNotes : undefined,
              prefHints: prefHints || undefined,
              actionHints: actionHints || undefined,
              form: draft?.answers.form,
              orientation: draft?.answers.orientation,
              projection: draft?.answers.projection,
            }
          })(),
          studioMode: runMode,
          colorScheme: withUser.colorScheme,
          themeColor: withUser.themeColor,
        },
        studioMode: runMode,
        effortTier: runTier,
        signal: controller.signal,
        currentAppId: withUser.id,
        sessionId: harnessPointer.id,
        onWorkingSetReleased: (slim) => {
          if (scope.studioBackend.available) {
            liveFilesRef.current = null
            setPreviewFiles(null)
            void releaseCachedFileBodies(appRef.current.id, [])
            return
          }
          liveFilesRef.current = slim
          const next = { ...appRef.current, files: slim }
          appRef.current = next
          void releaseCachedFileBodies(next.id, Object.keys(slim))
        },
        onEvent,
        pullLiveAnswers: () => {
          const queued = liveAnswersRef.current
          liveAnswersRef.current = []
          return queued
        },
      })
      } finally {
        if (markNativeFollow) nativeFollowActiveRef.current = false
        if (markNativeFollow) scheduleGroomLlmTraces()
      }

      const nativeId =
        ownStudioLeaseNativeRunId(readStudioRunLease(), withUser.id) ||
        nativeResumeId
      if (nativeId) nativeRunIdRef.current = nativeId
      nativeAwaiting =
        result.endReason === 'awaiting_user' && Boolean(nativeId)

      // Bounded like the run-start flush: a stalled putApp must not keep
      // busy/sendPending true after the agent has already finished.
      await Promise.race([
        persistChain.current.catch(() => {}),
        new Promise<void>((resolve) => {
          setTimeout(resolve, 2500)
        }),
      ])

        setStudioAgentRunCtx({
          scope, userContent, baseApp, attachments, opts,
          buildEventPorts, executeStudioAgentRun, hostRef, busyRef, autofixBusy,
          dismissedAutofixClusterRef, stopEpochRef, abortRef, nativeRunIdRef, firstCreateBusyRef,
          setBusy, setAwaitingUser, setAgentTurn, setActiveEstTurns, setHudPhase,
          setSoftProgress, softProgressRef, setWaitElapsedMs, setWaitEta, setBgTipVisible,
          busyStartedAtRef, phaseStartedAtRef, phaseForProgressRef, wasHiddenWhileBusyRef, setPreviewFiles,
          setPreviewEntry, liveFilesRef, liveEntryRef, liveTaskBriefRef, liveMetaRef,
          autoChatCollapsedRef, keepAliveRef, setKeepAliveActive, liveAnswersRef, setLiveAsk,
          nativeFollowActiveRef, createSpendOpenRef, setReloadToken, previewReload: scope.previewReload, setRuntimeErrors, setAutofixPass,
          setAutofixNote, pendingRedirectRef, liveAskRef, pendingHardForkAskRef, pendingCreatePlanSubmitRef,
          pendingContinueMakingRef, createNotesRef, lockMakeFollowUp, writeFirstAwaitingRevisionRef, makeFollowUpSentRevisionRef,
          layoutRescueRevisionRef, awaitingUserRef, firstGenUsableTipRef, firstGenUsableTipAppIdRef, tr,
          persist, commitPendingIfNeeded, persistChain, appRef, openAskPanel,
          stowCurrentPanel, setNameDraft, setError, setActiveEffortTier, onAppChange,
          effortPreferenceRef, panelStateRef, settings, draft, ideaText,
          liveHarness, surface, harnessSnap, runMode, agentSettings,
          liveLimit, runEpoch, controller, latestBase, prevLease,
          leaseForApp, priorContinue, agentUserPrompt, historyForRun, capturedBase,
          skipUser, withUser, stampedUser, harnessPointer, readyUser,
          onEvent, runEffortKey, result, nativeId, runCompletedOk,
          nativeAwaiting, pausedForAsk, chainedRun, promoFinished, runSettings,
          runTier,
        })
        await applyStudioAgentRunSuccess()
        runCompletedOk = studioAgentRunCtx.runCompletedOk
        nativeAwaiting = studioAgentRunCtx.nativeAwaiting
        pausedForAsk = studioAgentRunCtx.pausedForAsk
        chainedRun = studioAgentRunCtx.chainedRun
        promoFinished = studioAgentRunCtx.promoFinished
        runCompletedOk = true
      } catch (err) {
        setStudioAgentRunCtx({
          scope, userContent, baseApp, attachments, opts,
          buildEventPorts, executeStudioAgentRun, hostRef, busyRef, autofixBusy,
          dismissedAutofixClusterRef, stopEpochRef, abortRef, nativeRunIdRef, firstCreateBusyRef,
          setBusy, setAwaitingUser, setAgentTurn, setActiveEstTurns, setHudPhase,
          setSoftProgress, softProgressRef, setWaitElapsedMs, setWaitEta, setBgTipVisible,
          busyStartedAtRef, phaseStartedAtRef, phaseForProgressRef, wasHiddenWhileBusyRef, setPreviewFiles,
          setPreviewEntry, liveFilesRef, liveEntryRef, liveTaskBriefRef, liveMetaRef,
          autoChatCollapsedRef, keepAliveRef, setKeepAliveActive, liveAnswersRef, setLiveAsk,
          nativeFollowActiveRef, createSpendOpenRef, setReloadToken, previewReload: scope.previewReload, setRuntimeErrors, setAutofixPass,
          setAutofixNote, pendingRedirectRef, liveAskRef, pendingHardForkAskRef, pendingCreatePlanSubmitRef,
          pendingContinueMakingRef, createNotesRef, lockMakeFollowUp, writeFirstAwaitingRevisionRef, makeFollowUpSentRevisionRef,
          layoutRescueRevisionRef, awaitingUserRef, firstGenUsableTipRef, firstGenUsableTipAppIdRef, tr,
          persist, commitPendingIfNeeded, persistChain, appRef, openAskPanel,
          stowCurrentPanel, setNameDraft, setError, setActiveEffortTier, onAppChange,
          effortPreferenceRef, panelStateRef, settings, draft, ideaText,
          liveHarness, surface, harnessSnap, runMode, agentSettings,
          liveLimit, runEpoch, controller, latestBase, prevLease,
          leaseForApp, priorContinue, agentUserPrompt, historyForRun, capturedBase,
          skipUser, withUser, stampedUser, harnessPointer, readyUser,
          onEvent, runEffortKey, runCompletedOk,
          nativeAwaiting, pausedForAsk, chainedRun, promoFinished, })
        earlyReturn = await handleStudioAgentRunCatch(err)
        runCompletedOk = studioAgentRunCtx.runCompletedOk
        nativeAwaiting = studioAgentRunCtx.nativeAwaiting
        pausedForAsk = studioAgentRunCtx.pausedForAsk
        chainedRun = studioAgentRunCtx.chainedRun
        promoFinished = studioAgentRunCtx.promoFinished
      } finally {
        setStudioAgentRunCtx({
          scope, userContent, baseApp, attachments, opts,
          buildEventPorts, executeStudioAgentRun, hostRef, busyRef, autofixBusy,
          dismissedAutofixClusterRef, stopEpochRef, abortRef, nativeRunIdRef, firstCreateBusyRef,
          setBusy, setAwaitingUser, setAgentTurn, setActiveEstTurns, setHudPhase,
          setSoftProgress, softProgressRef, setWaitElapsedMs, setWaitEta, setBgTipVisible,
          busyStartedAtRef, phaseStartedAtRef, phaseForProgressRef, wasHiddenWhileBusyRef, setPreviewFiles,
          setPreviewEntry, liveFilesRef, liveEntryRef, liveTaskBriefRef, liveMetaRef,
          autoChatCollapsedRef, keepAliveRef, setKeepAliveActive, liveAnswersRef, setLiveAsk,
          nativeFollowActiveRef, createSpendOpenRef, setReloadToken, previewReload: scope.previewReload, setRuntimeErrors, setAutofixPass,
          setAutofixNote, pendingRedirectRef, liveAskRef, pendingHardForkAskRef, pendingCreatePlanSubmitRef,
          pendingContinueMakingRef, createNotesRef, lockMakeFollowUp, writeFirstAwaitingRevisionRef, makeFollowUpSentRevisionRef,
          layoutRescueRevisionRef, awaitingUserRef, firstGenUsableTipRef, firstGenUsableTipAppIdRef, tr,
          persist, commitPendingIfNeeded, persistChain, appRef, openAskPanel,
          stowCurrentPanel, setNameDraft, setError, setActiveEffortTier, onAppChange,
          effortPreferenceRef, panelStateRef, settings, draft, ideaText,
          liveHarness, surface, harnessSnap, runMode, agentSettings,
          liveLimit, runEpoch, controller, latestBase, prevLease,
          leaseForApp, priorContinue, agentUserPrompt, historyForRun, capturedBase,
          skipUser, withUser, stampedUser, harnessPointer, readyUser,
          onEvent, runEffortKey, runCompletedOk,
          nativeAwaiting, pausedForAsk, chainedRun, promoFinished, })
        await runStudioAgentRunFinally()
        runCompletedOk = studioAgentRunCtx.runCompletedOk
        nativeAwaiting = studioAgentRunCtx.nativeAwaiting
        pausedForAsk = studioAgentRunCtx.pausedForAsk
        chainedRun = studioAgentRunCtx.chainedRun
        promoFinished = studioAgentRunCtx.promoFinished
      }
    const appReady = !isEmptyStarterApp(appRef.current.files)
    const runSettled =
      runCompletedOk && !chainedRun && stopEpochRef.current === runEpoch
    if (runSettled && appReady) markFirstRunMade()
    if (runSettled && appReady) noteCreateBuilt(appRef.current.id)
    if (
      runSettled &&
      appReady &&
      firstGenUsableTipRef.current &&
      appRef.current.id === firstGenUsableTipAppIdRef.current
    ) {
      firstGenUsableTipRef.current = false
      firstGenUsableTipAppIdRef.current = null
      if (
        shouldOfferFirstSuccessModifyTip({
          runOk: true,
          wasFirstGeneration: true,
          createGuideActive: false,
          appReady,
          chainedRun: false,
        })
      ) {
        const h = hostRef.current
        void presentFirstSuccessModifyTip({
          title: h.tr('studio.tip.firstSuccessModify.title'),
          body: h.tr('studio.tip.firstSuccessModify.body'),
          confirmLabel: h.tr('studio.tip.firstSuccessModify.dismiss'),
        })
      }
    }
    if (earlyReturn) return earlyReturn
    return { ok: runCompletedOk }
}
