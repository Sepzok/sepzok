/** Session inspector diagnostics: stop reason, errors, full-grade transcript. */
import type { ChatMessage } from '../../types'
import type { PendingContinue } from '../agent/continueResume'
import { persistableToolDetail } from '../durableStore/persistChat.ts'
import type { StudioHarnessRunSnapshot } from '../studio/harnessRun.ts'
import { readLlmUserTurn } from './llmUserTurn.ts'

export const INSPECTOR_CONTENT_LIMIT = 4000
export const INSPECTOR_DETAIL_LIMIT = 8000
export const INSPECTOR_THINKING_LIMIT = 800
export const MAX_SESSION_ERRORS = 80
export const MAX_INSPECTOR_MESSAGES = 300

export type SessionStopReason =
  | 'finished'
  | 'awaiting_user'
  | 'incomplete'
  | 'effort_cap'
  | 'aborted'
  | 'error'

export type SessionErrorSource =
  | 'agent'
  | 'tool'
  | 'preview'
  | 'status'
  | 'journal'

export type SessionErrorEntry = {
  at: number
  source: SessionErrorSource
  text: string
  raw?: string
  toolName?: string
}

export type SessionStopSnapshot = {
  reason: SessionStopReason
  message: string
  detail?: string
  at: number
}

export type SessionAskSnapshot = {
  question: string
  purpose?: 'feedback' | 'choice' | 'plan'
  options?: string[]
  at?: number
}

export type SessionDiagnostics = {
  stop?: SessionStopSnapshot
  errors: SessionErrorEntry[]
  lastAsk?: SessionAskSnapshot
  taskBrief?: string | null
  /** User turn actually sent to the model (tails/prefs/lang line; not the bubble). */
  llmUserTurn?: string
  /** Studio harness/surface snapshot for every run (app/skin/scene/play/p3d/draw/voxel). */
  harness?: StudioHarnessRunSnapshot
}

export function sessionDiagnosticsHasPayload(
  diag?: SessionDiagnostics | null,
): boolean {
  return Boolean(
    diag?.stop ||
      diag?.lastAsk ||
      diag?.errors.length ||
      diag?.taskBrief ||
      diag?.llmUserTurn ||
      diag?.harness,
  )
}

export type InspectorMessage = {
  role: string
  kind?: string
  content: string
  detail?: string
  askPurpose?: string
  askOptions?: string[]
  createdAt?: number
  error?: boolean
}

function clip(text: string, limit: number): string {
  const value = text.trim()
  if (value.length <= limit) return value
  return `${value.slice(0, limit)}…`
}

function firstLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** Tool-error heading written by formatToolDetailBlock. */
const TOOL_ERROR_HEADING = /(?:^|\n)(错误|Error)\n/

const TOOL_FAIL_NARRATIVE = /没做成|失败|出错/

const STATUS_ERRORISH =
  /失败|报错|截断|上限|error|Error|HTTP \d{3}|无法|中断|停止/

const RAW_ERRORISH =
  /error|Error|fail|Fail|失败|HTTP \d{3}|ApiRequestError|TypeError|ReferenceError|SyntaxError/

export function inspectorMessageLooksLikeError(
  message: Pick<InspectorMessage, 'kind' | 'content' | 'detail' | 'error'>,
): boolean {
  if (message.error) return true
  const detail = message.detail || ''
  if (TOOL_ERROR_HEADING.test(detail)) return true
  const content = message.content || ''
  if (message.kind === 'tool' && TOOL_FAIL_NARRATIVE.test(content)) return true
  if (message.kind === 'status' && STATUS_ERRORISH.test(content)) return true
  if (
    (message.kind === 'chat' || !message.kind) &&
    detail &&
    RAW_ERRORISH.test(detail)
  ) {
    return true
  }
  return false
}

function contentLimitForKind(kind?: string): number {
  return kind === 'thinking' ? INSPECTOR_THINKING_LIMIT : INSPECTOR_CONTENT_LIMIT
}

export function toInspectorMessage(
  message:
    | Pick<
        ChatMessage,
        | 'role'
        | 'content'
        | 'kind'
        | 'detail'
        | 'askPurpose'
        | 'askOptions'
        | 'createdAt'
      >
    | InspectorMessage,
): InspectorMessage {
  const kind = 'kind' in message ? message.kind : undefined
  const detail =
    'detail' in message && typeof message.detail === 'string'
      ? persistableToolDetail(message.detail)
      : undefined
  const createdAt =
    'createdAt' in message && typeof message.createdAt === 'number'
      ? message.createdAt
      : undefined
  const askPurpose =
    'askPurpose' in message && message.askPurpose
      ? message.askPurpose
      : undefined
  const askOptions =
    'askOptions' in message && message.askOptions?.length
      ? message.askOptions
      : undefined
  const markedError = 'error' in message && message.error === true
  const row: InspectorMessage = {
    role: message.role,
    content: clip(
      typeof message.content === 'string' ? message.content : '',
      contentLimitForKind(kind),
    ),
    ...(kind ? { kind } : {}),
    ...(detail ? { detail } : {}),
    ...(askPurpose ? { askPurpose } : {}),
    ...(askOptions ? { askOptions } : {}),
    ...(createdAt ? { createdAt } : {}),
  }
  if (markedError || inspectorMessageLooksLikeError(row)) row.error = true
  return row
}

export function toInspectorMessages(
  messages: Array<
    | Pick<
        ChatMessage,
        | 'role'
        | 'content'
        | 'kind'
        | 'detail'
        | 'askPurpose'
        | 'askOptions'
        | 'createdAt'
      >
    | InspectorMessage
  >,
): InspectorMessage[] {
  return messages.map(toInspectorMessage)
}

/** Keep every error row; cap the rest to the newest messages. */
export function capInspectorMessages(
  messages: InspectorMessage[],
  limit = MAX_INSPECTOR_MESSAGES,
): InspectorMessage[] {
  if (messages.length <= limit) return messages
  const errorIdx = new Set<number>()
  messages.forEach((message, index) => {
    if (message.error) errorIdx.add(index)
  })
  const keepRest = Math.max(0, limit - errorIdx.size)
  const restIdx: number[] = []
  for (let i = messages.length - 1; i >= 0; i--) {
    if (errorIdx.has(i)) continue
    restIdx.push(i)
    if (restIdx.length >= keepRest) break
  }
  const keep = new Set<number>([...errorIdx, ...restIdx])
  return messages.filter((_, index) => keep.has(index))
}

export function collectErrorsFromMessages(
  messages: InspectorMessage[],
): SessionErrorEntry[] {
  const out: SessionErrorEntry[] = []
  for (const message of messages) {
    if (!inspectorMessageLooksLikeError(message)) continue
    const raw = message.detail?.trim()
    const text = firstLine(message.content) || firstLine(raw || '')
    if (!text) continue
    out.push({
      at: message.createdAt ?? 0,
      source:
        message.kind === 'tool'
          ? 'tool'
          : message.kind === 'status'
            ? 'status'
            : 'agent',
      text: clip(text, 400),
      ...(raw && raw !== text ? { raw: clip(raw, INSPECTOR_DETAIL_LIMIT) } : {}),
    })
  }
  return out
}

function errorDedupeKey(entry: SessionErrorEntry): string {
  return `${entry.source}\n${entry.text}`
}

export function mergeErrorEntries(
  ...lists: Array<SessionErrorEntry[] | undefined>
): SessionErrorEntry[] {
  const byKey = new Map<string, SessionErrorEntry>()
  for (const list of lists) {
    for (const entry of list || []) {
      const text = entry.text.trim()
      if (!text) continue
      const next: SessionErrorEntry = {
        at: entry.at,
        source: entry.source,
        text: clip(text, 400),
        ...(entry.raw?.trim()
          ? { raw: clip(entry.raw, INSPECTOR_DETAIL_LIMIT) }
          : {}),
        ...(entry.toolName?.trim() ? { toolName: entry.toolName.trim() } : {}),
      }
      const key = errorDedupeKey(next)
      const prev = byKey.get(key)
      if (!prev) {
        byKey.set(key, next)
        continue
      }
      const prevRaw = prev.raw || ''
      const nextRaw = next.raw || ''
      if (nextRaw.length > prevRaw.length) {
        byKey.set(key, { ...next, at: prev.at || next.at })
      }
    }
  }
  return [...byKey.values()]
    .sort((a, b) => a.at - b.at)
    .slice(-MAX_SESSION_ERRORS)
}

export function appendSessionError(
  prev: SessionDiagnostics | null | undefined,
  entry: SessionErrorEntry,
): SessionDiagnostics {
  return {
    ...(prev || { errors: [] }),
    errors: mergeErrorEntries(prev?.errors, [entry]),
    ...(prev?.harness ? { harness: prev.harness } : {}),
  }
}

export function stopFromPendingContinue(
  pending: PendingContinue,
  fallbackMessage = '',
): SessionStopSnapshot {
  return {
    reason: pending.reason,
    message: (pending.lastAssistant || fallbackMessage).trim(),
    ...(pending.lastUserPrompt?.trim()
      ? { detail: pending.lastUserPrompt.trim().slice(0, 800) }
      : {}),
    at: pending.stoppedAt,
  }
}

export function stopFromEndReason(
  endReason: SessionStopReason,
  message: string,
  at: number,
): SessionStopSnapshot {
  return {
    reason: endReason,
    message: message.trim(),
    at,
  }
}

export function mergeSessionDiagnostics(
  archived?: SessionDiagnostics | null,
  live?: SessionDiagnostics | null,
): SessionDiagnostics | undefined {
  if (!archived && !live) return undefined
  const errors = mergeErrorEntries(archived?.errors, live?.errors)
  const stop = live?.stop || archived?.stop
  const lastAsk = live?.lastAsk || archived?.lastAsk
  const taskBrief =
    live?.taskBrief !== undefined ? live.taskBrief : archived?.taskBrief
  const llmUserTurn =
    live?.llmUserTurn !== undefined ? live.llmUserTurn : archived?.llmUserTurn
  const harness = live?.harness || archived?.harness
  if (
    !stop &&
    !lastAsk &&
    !errors.length &&
    taskBrief == null &&
    !llmUserTurn &&
    !harness
  ) {
    return undefined
  }
  return {
    errors,
    ...(stop ? { stop } : {}),
    ...(lastAsk ? { lastAsk } : {}),
    ...(taskBrief !== undefined ? { taskBrief } : {}),
    ...(llmUserTurn ? { llmUserTurn } : {}),
    ...(harness ? { harness } : {}),
  }
}

export function lastAskFromMessages(
  messages: InspectorMessage[],
): SessionAskSnapshot | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (message?.kind !== 'ask') continue
    const question = message.content.trim()
    if (!question) continue
    return {
      question,
      ...(message.askPurpose ? { purpose: message.askPurpose as 'feedback' | 'choice' } : {}),
      ...(message.askOptions?.length ? { options: message.askOptions } : {}),
      ...(message.createdAt ? { at: message.createdAt } : {}),
    }
  }
  return undefined
}

export function buildSessionDiagnostics(input: {
  prev?: SessionDiagnostics | null
  messages: Array<
    | Pick<
        ChatMessage,
        | 'role'
        | 'content'
        | 'kind'
        | 'detail'
        | 'askPurpose'
        | 'askOptions'
        | 'createdAt'
      >
    | InspectorMessage
  >
  pendingContinue?: PendingContinue | null
  pendingAsk?: {
    question: string
    options?: string[]
    purpose?: 'feedback' | 'choice' | 'plan'
    askedAt?: number
  } | null
  endReason?: SessionStopReason
  summary?: string
  taskBrief?: string | null
  extraErrors?: SessionErrorEntry[]
  now?: number
  llmUserTurn?: string | null
  harness?: StudioHarnessRunSnapshot | null
}): SessionDiagnostics {
  const now = input.now ?? Date.now()
  const inspector = toInspectorMessages(input.messages)
  const fromMessages = collectErrorsFromMessages(inspector)
  const errors = mergeErrorEntries(
    input.prev?.errors,
    fromMessages,
    input.extraErrors,
  )

  let stop = input.prev?.stop
  if (input.pendingContinue) {
    stop = stopFromPendingContinue(
      input.pendingContinue,
      input.summary || stop?.message || '',
    )
  } else if (input.endReason === 'awaiting_user' || input.pendingAsk) {
    stop = {
      reason: 'awaiting_user',
      message:
        input.pendingAsk?.question?.trim() ||
        input.summary?.trim() ||
        stop?.message ||
        '',
      at: input.pendingAsk?.askedAt || now,
    }
  } else if (input.endReason) {
    stop = stopFromEndReason(input.endReason, input.summary || stop?.message || '', now)
  }

  const lastAsk = input.pendingAsk?.question?.trim()
    ? {
        question: input.pendingAsk.question.trim(),
        ...(input.pendingAsk.purpose
          ? { purpose: input.pendingAsk.purpose }
          : {}),
        ...(input.pendingAsk.options?.length
          ? { options: input.pendingAsk.options }
          : {}),
        ...(input.pendingAsk.askedAt ? { at: input.pendingAsk.askedAt } : {}),
      }
    : lastAskFromMessages(inspector) || input.prev?.lastAsk

  const taskBrief =
    input.taskBrief !== undefined ? input.taskBrief : input.prev?.taskBrief

  const fromInput =
    input.llmUserTurn !== undefined ? input.llmUserTurn : undefined
  const llmUserTurn =
    (fromInput && fromInput.trim()) ||
    input.prev?.llmUserTurn ||
    readLlmUserTurn() ||
    undefined

  const harness = input.harness || input.prev?.harness

  return {
    errors,
    ...(stop ? { stop } : {}),
    ...(lastAsk ? { lastAsk } : {}),
    ...(taskBrief !== undefined ? { taskBrief } : {}),
    ...(llmUserTurn ? { llmUserTurn } : {}),
    ...(harness ? { harness } : {}),
  }
}
