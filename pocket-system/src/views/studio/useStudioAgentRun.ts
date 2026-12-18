import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CreateSessionHost, CreateSessionRuntime } from '../../lib/studio/createSessionRuntime.ts'
import { requireSessionActions } from '../../lib/studio/sessionActions.ts'
import type { AskChipId, LiveAnswer } from '../../lib/agent/askResume'
import { setAgentLlmLivePreview } from '../../lib/agent/llmLivePreview.ts'
import { isOnDeviceChatTokenEvent, subscribeOnDeviceLlmNative } from '../../lib/llm/ondevice/infer.ts'
import { liveTokensPerSecond } from '../../lib/llm/tokenSpeed.ts'
import {
  abortStudioAgentNative,
  studioAgentPreviewReload,
} from '../../lib/studioAgentNative'
import { requestPreviewDeviceScan } from '../../lib/studio/companionShowcaseStore.ts'
import { createStudioPreviewReloadScheduler } from '../../lib/studio/previewReloadSchedule.ts'
import { resolveStudioRunBackend } from '../../lib/studio/studioRunBackend.ts'
import { readStudioRunLease } from '../../lib/studioRunLease'
import { ownStudioLeaseNativeRunId } from '../../lib/studioRunResume'
import { createPlanCountdownLease } from '../../lib/studio/planCountdownLease.ts'
import { releaseHostDeviceWake } from '../../lib/deviceHost'
import { acquireTaskKeepAlive, releaseTaskKeepAlive, updateTaskKeepAlive } from '../../lib/taskKeepAlive'
import { getEffortLimits } from '../../lib/agent/effortTier'
import type { PickedImage } from '../../lib/pickImageFiles'
import { REMEMBER_CHOICE_DEFAULT } from '../../lib/rememberedChoices.ts'
import { isHostUiHot } from '../../lib/hostUiLane.ts'
import type { CreatePrefId, CreateSituation } from '../../lib/studio/createPrefs.ts'
import { resolveHudPlainState, type HudPlainPhase } from '../../lib/studioHudPlain'
import { computeEta, computeSoftProgress, readRunDurationEwma, type EtaResult } from '../../lib/studioWaitProgress'
import type { AppFileMap, AppIcon, PocketApp, RuntimeErrorPayload } from '../../types'
import type { CreateNote } from '../../lib/studio/createNoteQueue.ts'
import type { StudioAgentHost, StudioAgentRun, StudioTranslate } from './agentRun/01-types.ts'
import { useStudioRunAgent } from './agentRun/03-runAgent.ts'
import { useStudioAsk, useStudioPendingAsk } from './agentRun/04-askContinue.ts'
import { createStudioBrief, useStudioBriefAppEffect } from './agentRun/05-brief.ts'
import { useStudioSend } from './agentRun/06-send.ts'
import { useStudioAutofixClusterReset, useStudioAutoRepair } from './agentRun/07-autoRepair.ts'
import { useStudioForeground } from './agentRun/08-foregroundResume.ts'
import { runtimeErrorClusterKey } from '../../lib/studio/autofixGate'

export type { StudioAgentHost, StudioAgentRun, StudioTranslate }

export function useStudioAgentRun(host: StudioAgentHost): StudioAgentRun {
  const { app, settings, tr, persist, appRef, onAppChange } = host
  const hostRef = useRef(host)
  hostRef.current = host
  const studioBackend = useMemo(() => resolveStudioRunBackend(), [])
  const { activeEffortTier } = host

  const [busy, setBusy] = useState(false)
  const [awaitingUser, setAwaitingUser] = useState(
    () => Boolean(app.pendingAsk?.question),
  )
  const [liveAsk, setLiveAsk] = useState<PocketApp['liveAsk']>(
    () => app.liveAsk ?? null,
  )
  const liveAskRef = useRef(liveAsk)
  liveAskRef.current = liveAsk
  const [createPrefsRemember, setCreatePrefsRemember] = useState(
    REMEMBER_CHOICE_DEFAULT,
  )
  const [createPrefsSession, setCreatePrefsSession] = useState<{
    display: string
    agentUserPrompt: string
    images: PickedImage[]
    text: string
    attachGuide: boolean
    phaseAtSend: NonNullable<StudioAgentHost['createGuidePhase']> | null
    situation: CreateSituation
    queue: CreatePrefId[]
    index: number
    answers: Partial<Record<CreatePrefId, string>>
  } | null>(null)
  const createPrefsSessionRef = useRef(createPrefsSession)
  createPrefsSessionRef.current = createPrefsSession
  const createPrefsRememberRef = useRef(createPrefsRemember)
  createPrefsRememberRef.current = createPrefsRemember
  const skipCreatePrefsRef = useRef(false)
  const createBriefDoneRef = useRef(false)
  const createBriefActiveRef = useRef(false)
  const createBriefAbortRef = useRef<AbortController | null>(null)
  const createBriefHeldRef = useRef<{
    text: string
    images: PickedImage[]
  } | null>(null)
  const createBriefReadyRef = useRef(false)
  const createBriefAppIdRef = useRef<string | null>(null)
  const lastBriefRecapRef = useRef('')
  const [createBriefActive, setCreateBriefActive] = useState(false)
  const [createBrief, setCreateBrief] = useState<{
    recap: string
    followUps: CreatePrefId[]
    loading: boolean
    minutesMin: number
    minutesMax: number
  } | null>(null)
  const [ideaBusy, setIdeaBusy] = useState(false)
  const [sendPending, setSendPending] = useState(false)
  const ideaBusyRef = useRef(false)
  const ideaAbortRef = useRef<AbortController | null>(null)
  const createSpendOpenRef = useRef(false)
  const createPrefsAnswersRef = useRef<
    Partial<Record<CreatePrefId, string>> | undefined
  >(undefined)
  const createPrefsCustomsRef = useRef<
    Partial<Record<CreatePrefId, string>> | undefined
  >(undefined)
  const awaitingUserRef = useRef(awaitingUser)
  awaitingUserRef.current = awaitingUser
  const [runtimeErrors, setRuntimeErrors] = useState<RuntimeErrorPayload[]>([])
  const [reloadToken, setReloadToken] = useState(0)
  const previewReloadRef = useRef<ReturnType<
    typeof createStudioPreviewReloadScheduler
  > | null>(null)
  if (!previewReloadRef.current) {
    previewReloadRef.current = createStudioPreviewReloadScheduler({
      bumpReloadToken: () => setReloadToken((n) => n + 1),
      reloadNative: studioAgentPreviewReload,
      onReload: () => requestPreviewDeviceScan(),
    })
  }
  const previewReload = previewReloadRef.current
  useEffect(() => () => previewReload.cancel(), [previewReload])
  const [autofixPass, setAutofixPass] = useState(0)
  const [autofixNote, setAutofixNote] = useState('')
  const [agentTurn, setAgentTurn] = useState(0)
  const [previewFiles, setPreviewFiles] = useState<AppFileMap | null>(null)
  const [previewEntry, setPreviewEntry] = useState<string | null>(null)
  const [hudPhase, setHudPhase] = useState<HudPlainPhase | null>(null)
  const [softProgress, setSoftProgress] = useState(0)
  const [waitElapsedMs, setWaitElapsedMs] = useState(0)
  const [liveTokPerSec, setLiveTokPerSec] = useState<number | null>(null)
  const [waitEta, setWaitEta] = useState<EtaResult | null>(null)
  const [bgTipVisible, setBgTipVisible] = useState(false)
  const [activeEstTurns, setActiveEstTurns] = useState<number | null>(null)
  const busyStartedAtRef = useRef<number | null>(null)
  const phaseStartedAtRef = useRef<number | null>(null)
  const phaseForProgressRef = useRef<HudPlainPhase | null>(null)
  const wasHiddenWhileBusyRef = useRef(false)
  const softProgressRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const stopEpochRef = useRef(0)
  const [planCountdownLease] = useState(() => createPlanCountdownLease(appRef, stopEpochRef))
  useEffect(() => {
    planCountdownLease.discardStale()
  }, [app.id, app.createPlan?.revision, planCountdownLease])
  const preparingRef = useRef<ReturnType<typeof acquireTaskKeepAlive> | null>(null)
  const nativeRunIdRef = useRef<string | null>(null)
  const nativeFollowActiveRef = useRef(false)
  const pendingRedirectRef = useRef<{
    display: string
    agentUserPrompt?: string
    images?: PickedImage[]
  } | null>(null)
  const pendingHardForkAskRef = useRef<{
    question: string
    options: string[]
  } | null>(null)
  const createNotesRef = useRef<CreateNote[]>([])
  const pendingCreatePlanSubmitRef = useRef<string | null>(null)
  const pendingContinueMakingRef = useRef<string | null>(null)
  const makeFollowUpSentRevisionRef = useRef<number | null>(null)
  const layoutRescueRevisionRef = useRef<number | null>(null)
  const [makeFollowUpSentRevision, setMakeFollowUpSentRevision] = useState<
    number | null
  >(null)
  /** Revision for which we sent write-first (还不能勾); clear once make follows. */
  const writeFirstAwaitingRevisionRef = useRef<number | null>(null)
  const [writeFirstAwaitingRevision, setWriteFirstAwaitingRevision] = useState<
    number | null
  >(null)
  const lockMakeFollowUp = (revision: number) => {
    makeFollowUpSentRevisionRef.current = revision
    setMakeFollowUpSentRevision(revision)
    if (writeFirstAwaitingRevisionRef.current != null) {
      writeFirstAwaitingRevisionRef.current = null
      setWriteFirstAwaitingRevision(null)
    }
  }
  const markWriteFirstAwaiting = (revision: number) => {
    writeFirstAwaitingRevisionRef.current = revision
    setWriteFirstAwaitingRevision(revision)
  }
  const firstCreateBusyRef = useRef(false)
  /** First start-making send: tip waits until that app's page leaves the blank starter. */
  const firstGenUsableTipRef = useRef(false)
  const firstGenUsableTipAppIdRef = useRef<string | null>(null)
  const [createNoteNoted, setCreateNoteNoted] = useState(false)
  const liveAnswersRef = useRef<LiveAnswer[]>([])
  const keepAliveRef = useRef<ReturnType<typeof acquireTaskKeepAlive> | null>(
    null,
  )
  const [keepAliveActive, setKeepAliveActive] = useState(false)
  const autofixBusy = useRef(false)
  const suppressAutofixUntilRef = useRef(0)
  const autofixTargetClusterRef = useRef('')
  const dismissedAutofixClusterRef = useRef('')
  const autoChatCollapsedRef = useRef(false)
  const busyRef = useRef(busy)
  busyRef.current = busy
  const liveFilesRef = useRef<AppFileMap | null>(null)
  const liveEntryRef = useRef<string | null>(null)
  const liveTaskBriefRef = useRef<string | null | undefined>(undefined)
  const liveMetaRef = useRef<{
    name?: string
    description?: string
    icon?: AppIcon | null
  }>({})
  /** Dedup Studio preview error re-flushes (same app session) before journaling. */
  const seenPreviewErrorsRef = useRef(new Set<string>())
  const answerAskRef = useRef<
    ((answer: string, chipId?: AskChipId) => Promise<void>) | null
  >(null)

  useEffect(() => {
    return () => {
      stopEpochRef.current += 1
      planCountdownLease.cancel()
      releaseTaskKeepAlive(preparingRef.current)
      preparingRef.current = null
      abortRef.current?.abort()
      releaseTaskKeepAlive(keepAliveRef.current)
      keepAliveRef.current = null
      setKeepAliveActive(false)
      releaseHostDeviceWake()
    }
  }, [])

  const hudPlainState = useMemo(
    () => resolveHudPlainState(busy, app.messages, hudPhase),
    [app.messages, busy, hudPhase],
  )

  const waitEtaLabel = useMemo(() => {
    if (awaitingUser) return ''
    if (!busy || !waitEta) return ''
    if (waitEta.kind === 'overtime') return tr('studio.hud.wait.overtime')
    const band = waitEta.minuteBand
    if (!band) return ''
    if (band[0] === 0) return tr('studio.hud.wait.etaUnderOne')
    return tr('studio.hud.wait.eta', { lo: String(band[0]), hi: String(band[1]) })
  }, [awaitingUser, busy, waitEta, tr])

  const sendSlot = { current: null as any }
  const persistSlot = { current: null as any }
  const scope = {
    preparingRef, planCountdownLease,
    host, hostRef, liveAskRef, createPrefsSessionRef, createPrefsRememberRef, skipCreatePrefsRef, createBriefDoneRef, createBriefActiveRef, createBriefAbortRef, createBriefHeldRef, createBriefReadyRef, createBriefAppIdRef, lastBriefRecapRef, ideaBusyRef, ideaAbortRef, createSpendOpenRef, createPrefsAnswersRef, createPrefsCustomsRef, awaitingUserRef, busyStartedAtRef, phaseStartedAtRef, phaseForProgressRef, wasHiddenWhileBusyRef, softProgressRef, abortRef, stopEpochRef, nativeRunIdRef, nativeFollowActiveRef, pendingRedirectRef, pendingHardForkAskRef, createNotesRef, pendingCreatePlanSubmitRef, pendingContinueMakingRef, makeFollowUpSentRevisionRef, layoutRescueRevisionRef, writeFirstAwaitingRevisionRef, lockMakeFollowUp, markWriteFirstAwaiting, firstCreateBusyRef, firstGenUsableTipRef, firstGenUsableTipAppIdRef, liveAnswersRef, keepAliveRef, autofixBusy, suppressAutofixUntilRef, autofixTargetClusterRef, dismissedAutofixClusterRef, autoChatCollapsedRef, busyRef, liveFilesRef, liveEntryRef, liveTaskBriefRef, liveMetaRef, seenPreviewErrorsRef, answerAskRef, hudPlainState, waitEtaLabel, busy, setBusy, awaitingUser, setAwaitingUser, liveAsk, setLiveAsk, createPrefsRemember, setCreatePrefsRemember, createPrefsSession, setCreatePrefsSession, createBriefActive, setCreateBriefActive, createBrief, setCreateBrief, ideaBusy, setIdeaBusy, sendPending, setSendPending, runtimeErrors, setRuntimeErrors, reloadToken, setReloadToken, previewReload, autofixPass, setAutofixPass, autofixNote, setAutofixNote, agentTurn, setAgentTurn, previewFiles, setPreviewFiles, previewEntry, setPreviewEntry, hudPhase, setHudPhase, softProgress, setSoftProgress, waitElapsedMs, setWaitElapsedMs, liveTokPerSec, setLiveTokPerSec, waitEta, setWaitEta, bgTipVisible, setBgTipVisible, activeEstTurns, setActiveEstTurns, makeFollowUpSentRevision, setMakeFollowUpSentRevision, writeFirstAwaitingRevision, setWriteFirstAwaitingRevision, createNoteNoted, setCreateNoteNoted, keepAliveActive, setKeepAliveActive, app, settings, tr, persist, appRef, onAppChange, activeEffortTier, studioBackend,
  }
  const { runAgent, buildEventPorts } = useStudioRunAgent(scope)
  const ask = useStudioAsk({
    ...scope,
    runAgent,
    send: (override: any) => sendSlot.current(override),
  })
  const brief = createStudioBrief({
    ...scope,
    send: (override: any) => sendSlot.current(override),
    persistLiveApp: () => persistSlot.current(),
  })
  const sent = useStudioSend({
    ...scope,
    runAgent,
    answerAsk: ask.answerAsk,
    startCreateBrief: brief.startCreateBrief,
    clearCreateBrief: brief.clearCreateBrief,
  })
  sendSlot.current = sent.send
  persistSlot.current = sent.persistLiveApp
  useStudioPendingAsk(scope)
  useStudioAutofixClusterReset(scope)
  useStudioBriefAppEffect({
    ...scope,
    clearCreateBrief: brief.clearCreateBrief,
  })
  const { onErrors, manualFix } = useStudioAutoRepair({
    ...scope,
    runAgent,
  })
  const {
    answerAsk,
    continueRun,
    dismissPendingAsk,
    dismissPendingContinue,
    createPrefsAsk,
  } = ask
  const { clearCreateBrief, confirmCreateBrief } = brief
  const { send, enqueueCreateNote } = sent

  const submitCreatePlan = useCallback(
    () => requireSessionActions(host.pluginHost).confirmPlan(),
    [host.pluginHost],
  )

  const stop = () => {
    planCountdownLease.cancel()
    stopEpochRef.current += 1
    releaseTaskKeepAlive(preparingRef.current)
    preparingRef.current = null
    if (autofixBusy.current) {
      dismissedAutofixClusterRef.current = autofixTargetClusterRef.current
      setAutofixNote('')
    }
    pendingRedirectRef.current = null
    pendingHardForkAskRef.current = null
    pendingCreatePlanSubmitRef.current = null
    pendingContinueMakingRef.current = null
    createNotesRef.current = []
    const stopRev = hostRef.current.appRef.current.createPlan?.revision
    if (typeof stopRev === 'number') lockMakeFollowUp(stopRev)
    abortRef.current?.abort()
    ideaAbortRef.current?.abort()
    ideaAbortRef.current = null
    ideaBusyRef.current = false
    setIdeaBusy(false)
    setSendPending(false)
    const nativeId =
      nativeRunIdRef.current ||
      ownStudioLeaseNativeRunId(readStudioRunLease(), appRef.current.id)
    if (nativeId) {
      try {
        abortStudioAgentNative(nativeId)
      } catch {
        /* bridge can throw; the button still has to leave 停止 */
      }
    }
    if (createBriefActiveRef.current || createBriefAbortRef.current) {
      clearCreateBrief()
    }
    setBusy(false)
    setAgentLlmLivePreview('')
    setHudPhase(null)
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

  const dismissAutofixNote = () => {
    if (autofixBusy.current) {
      stop()
      return
    }
    const key =
      autofixTargetClusterRef.current ||
      runtimeErrorClusterKey(runtimeErrors, appRef.current.id)
    if (key) dismissedAutofixClusterRef.current = key
    setAutofixNote('')
  }

  useEffect(() => {
    if (!busy || !keepAliveRef.current) return
    if (!waitEtaLabel) return
    updateTaskKeepAlive(keepAliveRef.current, { text: waitEtaLabel })
  }, [busy, waitEtaLabel])

  useEffect(() => {
    if (!busy) {
      setLiveTokPerSec(null)
      return
    }
    const stamps: number[] = []
    const unsub = subscribeOnDeviceLlmNative((ev) => {
      if (!isOnDeviceChatTokenEvent(ev)) return
      const now = Date.now()
      stamps.push(now)
      if (stamps.length > 200) stamps.splice(0, stamps.length - 120)
      setLiveTokPerSec(liveTokensPerSecond(stamps, now))
    })
    return () => {
      unsub()
      setLiveTokPerSec(null)
    }
  }, [busy])

  useEffect(() => {
    if (!busy || hudPlainState === 'idle') return
    if (phaseForProgressRef.current !== hudPlainState) {
      phaseForProgressRef.current = hudPlainState
      phaseStartedAtRef.current = Date.now()
    }
  }, [busy, hudPlainState])

  useEffect(() => {
    if (!busy || !host.sessionActive) return
    const tick = () => {
      if (isHostUiHot()) return
      const started = busyStartedAtRef.current
      if (started == null) return
      const elapsed = Date.now() - started
      setWaitElapsedMs(elapsed)
      const phase =
        hudPlainState === 'idle'
          ? 'thinking'
          : (hudPlainState as HudPlainPhase)
      const phaseElapsed = Date.now() - (phaseStartedAtRef.current ?? started)
      const maxTurns =
        activeEffortTier != null
          ? getEffortLimits(activeEffortTier).maxTurns
          : null
      const nextProgress = computeSoftProgress({
        phase,
        phaseElapsedMs: phaseElapsed,
        previousProgress: softProgressRef.current,
        agentTurn,
        maxTurns,
      })
      softProgressRef.current = nextProgress
      setSoftProgress(nextProgress)
      const ewma = readRunDurationEwma()[activeEffortTier || 'standard'] ?? null
      setWaitEta(
        computeEta({
          phase,
          softProgress: nextProgress,
          elapsedMs: elapsed,
          effort: activeEffortTier,
          estTurns: activeEstTurns,
          ewmaMs: ewma,
        }),
      )
    }
    tick()
    const id = window.setInterval(tick, 500)
    return () => window.clearInterval(id)
  }, [
    busy,
    hudPlainState,
    agentTurn,
    activeEffortTier,
    activeEstTurns,
    host.sessionActive,
  ])

  useEffect(() => {
    if (!busy) {
      wasHiddenWhileBusyRef.current = false
      return
    }
    const onVis = () => {
      if (document.hidden) {
        wasHiddenWhileBusyRef.current = true
      } else if (wasHiddenWhileBusyRef.current) {
        setBgTipVisible(true)
        wasHiddenWhileBusyRef.current = false
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [busy])

  useStudioForeground({
    ...scope,
    buildEventPorts,
  })

  const createSessionRuntimeRef = useRef<CreateSessionRuntime | null>(null)
  if (!createSessionRuntimeRef.current) {
    createSessionRuntimeRef.current = {
      hostRef: hostRef as { current: CreateSessionHost },
      ideaAbortRef,
      ideaBusyRef,
      setIdeaBusy,
      persist,
      liveAskRef,
      setAwaitingUser,
      setLiveAsk,
      busyRef,
      awaitingUserRef,
      writeFirstAwaitingRevisionRef,
      makeFollowUpSentRevisionRef,
      pendingContinueMakingRef,
      pendingCreatePlanSubmitRef,
      lastBriefRecapRef,
      lockMakeFollowUp,
      markWriteFirstAwaiting,
      send,
      previewFilesRef: { current: previewFiles },
      previewEntryRef: { current: previewEntry },
    }
  }
  const createSessionRuntime = createSessionRuntimeRef.current
  createSessionRuntime.persist = persist
  createSessionRuntime.setIdeaBusy = setIdeaBusy
  createSessionRuntime.setAwaitingUser = setAwaitingUser
  createSessionRuntime.setLiveAsk = setLiveAsk
  createSessionRuntime.lockMakeFollowUp = lockMakeFollowUp
  createSessionRuntime.markWriteFirstAwaiting = markWriteFirstAwaiting
  createSessionRuntime.send = send
  createSessionRuntime.previewFilesRef!.current = previewFiles
  createSessionRuntime.previewEntryRef!.current = previewEntry

  return {
    busy,
    setBusy,
    awaitingUser,
    setAwaitingUser,
    awaitingUserRef,
    busyRef,
    keepAliveActive,
    agentTurn,
    setAgentTurn,
    hudPhase,
    softProgress,
    waitElapsedMs,
    liveTokPerSec,
    waitEta,
    bgTipVisible,
    setBgTipVisible,
    autofixPass,
    autofixNote,
    setAutofixNote,
    runtimeErrors,
    setRuntimeErrors,
    previewFiles,
    nativeIsolatePreview: studioBackend.available,
studioBackend,
    previewEntry,
    reloadToken,
    setReloadToken,
    previewReload,
    activeEstTurns,
    setActiveEstTurns,
    waitEtaLabel,
    runAgent,
    send,
    stop,
    dismissAutofixNote,
    manualFix,
    answerAsk,
    continueRun,
    dismissPendingAsk,
    dismissPendingContinue,
    liveAsk,
    createPrefsAsk,
    createBriefActive,
    createBrief,
    confirmCreateBrief,
    ideaBusy,
    sendPending,
    onErrors,
    enqueueCreateNote,
    createNoteNoted,
    submitCreatePlan,
    createSessionRuntime,
    planCountdownLease,
    makeFollowUpSentRevision,
    writeFirstAwaitingRevision,
  }
}
