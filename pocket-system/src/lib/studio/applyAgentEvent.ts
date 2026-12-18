/**
 * Shared Studio Agent event apply — live run and foreground catch-up use the
 * same path so transcript / liveAsk / pendingAsk stay on disk.
 */
import { setAgentLlmLivePreview } from '../agent/llmLivePreview.ts'
import { recordAgentLoopError } from '../diagnostics/issueJournal.ts'
import {
  softErrorMessage,
  technicalErrorDetail,
} from '../diagnostics/userFacingError.ts'
import {
  createImHint,
  ideaCardPostedAfterLastUser,
  uniqueIdeaFollowUpChat,
} from './createImTurns.ts'
import { shouldSuppressCreateReplayErrorToast } from './createReplayErrorSurface.ts'
import type { AgentEvent } from '../agent/kernel/types.ts'
import { formatToolEndMessage, formatToolStartMessage } from '../agent/toolNarrative.ts'
import { newId } from '../id.ts'
import type { MessageParams } from '../i18n/types.ts'
import { toolNameToHudPhase, type HudPlainPhase } from '../studioHudPlain.ts'
import type { ChatMessage, PocketApp } from '../../types.ts'
import {
  applyHostFeedbackAsk,
  hostAskNameCandidates,
  hostFeedbackAskLabels,
} from './createLayout.ts'

export function shouldSkipAppliedSeq(
  seq: number | undefined,
  lastAppliedSeq: number,
): boolean {
  return typeof seq === 'number' && seq > 0 && seq <= lastAppliedSeq
}

export type ApplyStudioAgentEventPorts = {
  lastAppliedSeq?: number
  onAppliedSeq?: (seq: number) => void
  getApp: () => PocketApp
  commitApp: (next: PocketApp) => void
  persist: (next: PocketApp) => void | Promise<unknown>
  appendTranscript: (msg: ChatMessage) => void
  applyToolEndTranscript: (msg: ChatMessage) => void
  setError: (msg: string, detail?: string) => void
  setAgentTurn?: (turn: number) => void
  setHudPhase: (phase: HudPlainPhase | null) => void
  setLiveLlmPreview: (text: string) => void
  setLiveAsk: (ask: PocketApp['liveAsk']) => void
  setAwaitingUser: (next: boolean) => void
  openAskPanel: () => void
  tr: (key: string, params?: MessageParams) => string
  awaitingUser?: () => boolean
  recordLoopError?: typeof recordAgentLoopError
  onToolEnd?: (event: AgentEvent) => void
  /** Native heap compact: drop unopened file bodies. No user-facing copy. */
  onHeapCompact?: () => void
  /**
   * Native request_http_gateway: open setup modal (prefill from optionActions[1]).
   * Host resumes the ask after save/cancel.
   */
  openHttpGatewaySetup?: (draftJson: string, question: string) => void
}

function eventMsg(
  role: ChatMessage['role'],
  content: string,
  extra?: Pick<
    ChatMessage,
    | 'kind'
    | 'usage'
    | 'detail'
    | 'askOptions'
    | 'askPurpose'
    | 'nextSteps'
  >,
): ChatMessage {
  const kind =
    extra?.kind ??
    (role === 'user' || role === 'assistant' ? ('chat' as const) : undefined)
  const detail = extra?.detail?.trim()
  const askOptions = extra?.askOptions?.length ? extra.askOptions : undefined
  return {
    id: newId('msg'),
    role,
    content,
    createdAt: Date.now(),
    ...(kind ? { kind } : {}),
    ...(extra?.usage ? { usage: extra.usage } : {}),
    ...(detail ? { detail } : {}),
    ...(askOptions ? { askOptions } : {}),
    ...(extra?.askPurpose ? { askPurpose: extra.askPurpose } : {}),
    ...(extra?.nextSteps?.length ? { nextSteps: extra.nextSteps } : {}),
  }
}

export function transcriptHasAsk(
  messages: Pick<ChatMessage, 'role' | 'kind' | 'content'>[],
  question: string,
): boolean {
  const q = question.trim()
  if (!q) return false
  return messages.some(
    (m) =>
      m.role === 'assistant' && m.kind === 'ask' && m.content.trim() === q,
  )
}

function layoutAskLabels(
  tr: ApplyStudioAgentEventPorts['tr'],
  app: PocketApp,
) {
  const names = hostAskNameCandidates(app)
  return hostFeedbackAskLabels(tr, app.name, { names })
}

function rememberSeq(event: AgentEvent, ports: ApplyStudioAgentEventPorts): void {
  const seq = event.seq
  if (typeof seq === 'number' && seq > 0) ports.onAppliedSeq?.(seq)
}

function publishLivePreview(
  ports: ApplyStudioAgentEventPorts,
  text: string,
  kind: 'thinking' | 'text' | '' = '',
): void {
  setAgentLlmLivePreview(text, kind)
  ports.setLiveLlmPreview(text)
}

export function applyStudioAgentEvent(
  event: AgentEvent,
  ports: ApplyStudioAgentEventPorts,
): boolean {
  const last = ports.lastAppliedSeq ?? 0
  if (shouldSkipAppliedSeq(event.seq, last)) return false

  if (event.type === 'turn' && event.turn) {
    ports.setAgentTurn?.(event.turn)
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'error' && event.text) {
    const app = ports.getApp()
    const record = ports.recordLoopError ?? recordAgentLoopError
    record(event.text, { appId: app.id, appName: app.name })
    const soft = softErrorMessage(event.text)
    const raw = technicalErrorDetail(event.text)
    const detail = raw && raw !== soft ? raw : ''
    if (shouldSuppressCreateReplayErrorToast(event.text, soft)) {
      rememberSeq(event, ports)
      return true
    }
    ports.appendTranscript(
      createImHint(soft, detail ? { detail } : undefined),
    )
    ports.setError(soft, detail || undefined)
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'status' && event.text) {
    ports.appendTranscript(eventMsg('system', event.text, { kind: 'status' }))
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'llm_live' && event.text) {
    ports.setHudPhase('thinking')
    publishLivePreview(
      ports,
      event.text,
      event.liveKind === 'thinking' || event.liveKind === 'text'
        ? event.liveKind
        : '',
    )
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'thinking' && event.text) {
    ports.setHudPhase('thinking')
    publishLivePreview(ports, '')
    ports.appendTranscript(
      eventMsg('assistant', event.text, {
        kind: 'thinking',
        ...(event.usage ? { usage: event.usage } : {}),
      }),
    )
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'text' && event.text) {
    publishLivePreview(ports, '')
    ports.appendTranscript(
      eventMsg('assistant', event.text, {
        kind: 'assistant',
        ...(event.usage ? { usage: event.usage } : {}),
      }),
    )
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'tool_start') {
    ports.setHudPhase(toolNameToHudPhase(event.toolName))
    const bubble = formatToolStartMessage(event.toolName, event.toolArgs)
    publishLivePreview(ports, bubble.narrative, 'text')
    ports.appendTranscript(
      eventMsg('assistant', bubble.narrative, {
        kind: 'tool',
        detail: bubble.detail,
      }),
    )
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'studio_heap_compact') {
    ports.onHeapCompact?.()
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'need_file') {
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'tool_end') {
    const bubble = formatToolEndMessage(
      event.toolName,
      event.toolResult,
      event.isError,
      event.toolArgs,
    )
    publishLivePreview(ports, bubble.narrative, 'text')
    ports.applyToolEndTranscript(
      eventMsg('assistant', bubble.narrative, {
        kind: 'tool',
        detail: bubble.detail,
      }),
    )
    ports.onToolEnd?.(event)
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'live_ask') {
    const question = (event.question || event.text || '').trim()
    if (!question) return false
    const nextLiveAsk: NonNullable<PocketApp['liveAsk']> = {
      question,
      options: event.options,
      purpose: 'plan',
      ...(event.rows?.length ? { rows: event.rows } : {}),
    }
    ports.setLiveAsk(nextLiveAsk)
    const next = { ...ports.getApp(), liveAsk: nextLiveAsk }
    ports.commitApp(next)
    void ports.persist(next)
    if (!transcriptHasAsk(next.messages, question)) {
      ports.appendTranscript(
        eventMsg('assistant', question, {
          kind: 'ask',
          askOptions: event.options?.length ? event.options : undefined,
          askPurpose: 'plan',
        }),
      )
    }
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'needs_input') {
    const question = (event.question || event.text || '').trim()
    if (!question) return false
    const httpGatewayAction = event.optionActions?.[0] === 'studio.http_gateway.setup'
    const httpGatewayDraftJson =
      httpGatewayAction && typeof event.optionActions?.[1] === 'string'
        ? event.optionActions[1]
        : ''
    if (httpGatewayAction && ports.openHttpGatewaySetup) {
      ports.setLiveAsk(null)
      ports.setAwaitingUser(true)
      ports.setHudPhase(null)
      publishLivePreview(ports, '')
      const current = ports.getApp()
      const pendingAsk = {
        question,
        purpose: 'choice' as const,
        askedAt: Date.now(),
        optionActions: ['studio.http_gateway.setup'],
      }
      const next = { ...current, liveAsk: null, pendingAsk }
      ports.commitApp(next)
      void ports.persist(next)
      ports.appendTranscript(
        eventMsg('system', ports.tr('studio.status.waitingForYou'), {
          kind: 'status',
        }),
      )
      ports.openHttpGatewaySetup(httpGatewayDraftJson || '{}', question)
      rememberSeq(event, ports)
      return true
    }
    ports.setLiveAsk(null)
    ports.setAwaitingUser(true)
    ports.setHudPhase(null)
    publishLivePreview(ports, '')
    ports.openAskPanel()
    const current = ports.getApp()
    const pendingAsk = applyHostFeedbackAsk(
      {
        question,
        options: event.options,
        purpose: event.purpose,
        askedAt: Date.now(),
        ...(event.rows?.length ? { rows: event.rows } : {}),
        ...(event.optionActions?.length
          ? { optionActions: event.optionActions }
          : {}),
      },
      layoutAskLabels(ports.tr, current),
    )
    const displayQuestion = pendingAsk.question
    const next = { ...current, liveAsk: null, pendingAsk }
    ports.commitApp(next)
    void ports.persist(next)
    ports.appendTranscript(
      eventMsg('system', ports.tr('studio.status.waitingForYou'), {
        kind: 'status',
      }),
    )
    if (!transcriptHasAsk(next.messages, displayQuestion)) {
      ports.appendTranscript(
        eventMsg('assistant', displayQuestion, {
          kind: 'ask',
          askOptions: event.options?.length ? event.options : undefined,
          askPurpose: event.purpose,
        }),
      )
    }
    rememberSeq(event, ports)
    return true
  }
  if (event.type === 'done') {
    if (ports.awaitingUser?.()) {
      rememberSeq(event, ports)
      return true
    }
    ports.setHudPhase('almostDone')
    publishLivePreview(ports, '')
    const summary = (event.text || '').trim()
    const doneChatExtra = {
      kind: 'chat' as const,
      ...(event.nextSteps?.length ? { nextSteps: event.nextSteps } : {}),
    }
    const messages = ports.getApp().messages
    const last = messages.at(-1)
    const idea = ideaCardPostedAfterLastUser(messages)
    const face = uniqueIdeaFollowUpChat(idea?.content ?? '', summary)
    const alreadySame =
      Boolean(face) &&
      last?.role === 'assistant' &&
      (last.kind === 'assistant' || last.kind === 'chat' || !last.kind) &&
      last.content.trim() === face
    if (face && !alreadySame) {
      ports.appendTranscript(eventMsg('assistant', face, doneChatExtra))
    } else if (alreadySame && last && last.kind !== 'chat') {
      const current = ports.getApp()
      const next = {
        ...current,
        messages: current.messages.map((message, index) =>
          index === current.messages.length - 1
            ? {
                ...message,
                kind: 'chat' as const,
                ...(event.nextSteps?.length
                  ? { nextSteps: event.nextSteps }
                  : {}),
              }
            : message,
        ),
      }
      ports.commitApp(next)
      void ports.persist(next)
    } else if (!summary) {
      ports.appendTranscript(
        eventMsg('system', ports.tr('studio.status.agentDone'), {
          kind: 'status',
        }),
      )
    }
    rememberSeq(event, ports)
    return true
  }
  rememberSeq(event, ports)
  return true
}

export type NativeSnapshotAsk = {
  liveAsk?: {
    question: string
    options?: string[]
    purpose?: 'feedback' | 'choice' | 'plan'
    assumption?: string
    rows?: import('../agent/askRows.ts').AskTableRow[]
  } | null
  pendingAsk?: {
    question: string
    options?: string[]
    purpose?: 'feedback' | 'choice' | 'plan'
    askedAt?: number
    rows?: import('../agent/askRows.ts').AskTableRow[]
    optionActions?: string[]
  } | null
}

/** Hydrate ask fields from native status/subscribe when events were skipped. */
export function applyNativeSnapshotAsk(
  snap: NativeSnapshotAsk & { phase?: string },
  ports: ApplyStudioAgentEventPorts,
): void {
  // After resumeAsk the phase is running but event buffers may still carry
  // the answered needs_input; only hydrate blocking asks while awaiting.
  const allowPending =
    snap.phase == null || snap.phase === 'awaiting_user'
  const pendingQ = allowPending
    ? snap.pendingAsk?.question?.trim()
    : ''
  if (pendingQ) {
    ports.setLiveAsk(null)
    ports.setAwaitingUser(true)
    ports.openAskPanel()
    const current = ports.getApp()
    const pendingAsk = applyHostFeedbackAsk(
      {
        question: pendingQ,
        options: snap.pendingAsk?.options,
        purpose: snap.pendingAsk?.purpose,
        askedAt: snap.pendingAsk?.askedAt ?? Date.now(),
        ...(snap.pendingAsk?.rows?.length
          ? { rows: snap.pendingAsk.rows }
          : {}),
        ...(snap.pendingAsk?.optionActions?.length
          ? { optionActions: snap.pendingAsk.optionActions }
          : {}),
      },
      layoutAskLabels(ports.tr, current),
    )
    const displayQuestion = pendingAsk.question
    const next = { ...current, liveAsk: null, pendingAsk }
    ports.commitApp(next)
    void ports.persist(next)
    if (!transcriptHasAsk(next.messages, displayQuestion)) {
      ports.appendTranscript(
        eventMsg('assistant', displayQuestion, {
          kind: 'ask',
          askOptions: snap.pendingAsk?.options?.length
            ? snap.pendingAsk.options
            : undefined,
          askPurpose: snap.pendingAsk?.purpose,
        }),
      )
    }
    return
  }
  const liveQ = snap.liveAsk?.question?.trim()
  if (!liveQ) return
  const nextLiveAsk: NonNullable<PocketApp['liveAsk']> = {
    question: liveQ,
    options: snap.liveAsk?.options,
    purpose: 'plan',
    ...(snap.liveAsk?.assumption
      ? { assumption: snap.liveAsk.assumption }
      : {}),
    ...(snap.liveAsk?.rows?.length ? { rows: snap.liveAsk.rows } : {}),
  }
  ports.setLiveAsk(nextLiveAsk)
  const next = { ...ports.getApp(), liveAsk: nextLiveAsk }
  ports.commitApp(next)
  void ports.persist(next)
  if (!transcriptHasAsk(next.messages, liveQ)) {
    ports.appendTranscript(
      eventMsg('assistant', liveQ, {
        kind: 'ask',
        askOptions: snap.liveAsk?.options?.length
          ? snap.liveAsk.options
          : undefined,
        askPurpose: 'plan',
      }),
    )
  }
}
