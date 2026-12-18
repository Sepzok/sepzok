/**
 * One-shot session snapshot for user feedback.
 * Independent of the standing session-details privacy toggle / session-stats upload.
 */
import type { TokenUsage } from '../../types.ts'
import {
  projectCalls,
  type LlmTraceSidecar,
} from '../llm/agentEventLog.ts'
import {
  inspectorShouldCollapseFileBody,
  type SessionInspectorRow,
} from '../llm/sessionInspector.ts'
import type {
  InspectorMessage,
  SessionDiagnostics,
} from '../llm/sessionDiagnostics.ts'
import { redactDeep } from './redact.ts'

export type FeedbackSessionSnapshot = {
  sessionId: string
  appId: string
  appName: string
  source: SessionInspectorRow['source']
  status: SessionInspectorRow['status']
  providerId?: string
  model?: string
  models?: string[]
  usage?: TokenUsage
  messageCount: number
  startedAt: number
  endedAt: number
  excerpt?: string
  messages?: InspectorMessage[]
  diagnostics?: SessionDiagnostics
  taskBrief?: string | null
  truncated?: boolean
  llmTrace?: {
    detailLevel: 'events' | 'calls'
    prefix?: unknown
    prefixHash?: string
    calls: ReturnType<typeof projectCalls>['calls']
    events?: LlmTraceSidecar['events']
  }
}

/** When set, the form auto-attaches that app’s session and hides the manual picker. */
export function feedbackLockedAppId(
  appId?: string | null,
  sessionId?: string | null,
): string {
  const fromApp = appId?.trim() || ''
  if (fromApp) return fromApp
  const sid = sessionId?.trim() || ''
  if (sid.startsWith('live:')) return sid.slice('live:'.length).trim()
  return ''
}

export function feedbackSessionPickerManual(lockedAppId?: string | null): boolean {
  return !lockedAppId?.trim()
}

export function feedbackSessionAttachStartsOn(
  sessionId?: string | null,
  appId?: string | null,
): boolean {
  return Boolean(sessionId?.trim() || appId?.trim())
}

export function pickFeedbackSessionRowForApp(
  rows: SessionInspectorRow[],
  appId: string,
  preferredSessionId?: string | null,
): SessionInspectorRow | undefined {
  const id = appId.trim()
  if (!id) return undefined
  const forApp = rows.filter((row) => row.appId === id)
  if (!forApp.length) return undefined
  const pref = preferredSessionId?.trim() || ''
  if (pref) {
    const preferred = forApp.find((row) => row.id === pref)
    if (preferred) return preferred
  }
  const current = forApp.find((row) => row.status === 'current')
  if (current) return current
  return forApp.reduce((best, row) =>
    row.updatedAt > best.updatedAt ? row : best,
  )
}

function collapseInspectorForFeedback(
  messages: InspectorMessage[],
): InspectorMessage[] {
  return messages.map((row) => {
    if (!inspectorShouldCollapseFileBody(row.detail, undefined)) return row
    const next = { ...row }
    delete next.detail
    return next
  })
}

export function buildFeedbackSessionSnapshot(
  row: SessionInspectorRow,
): FeedbackSessionSnapshot {
  const messages = row.messages.length
    ? (redactDeep(collapseInspectorForFeedback(row.messages)) as InspectorMessage[])
    : undefined
  const diagnostics = row.diagnostics
    ? (redactDeep({
        ...row.diagnostics,
        errors: row.diagnostics.errors.map((entry) => {
          if (!inspectorShouldCollapseFileBody(entry.raw, entry.toolName)) {
            return entry
          }
          const next = { ...entry }
          delete next.raw
          return next
        }),
      }) as SessionDiagnostics)
    : undefined
  const excerpt = row.excerpt?.trim()
    ? String(redactDeep(row.excerpt) || '').trim()
    : undefined
  const taskBrief =
    row.taskBrief !== undefined
      ? (redactDeep(row.taskBrief) as string | null | undefined)
      : diagnostics?.taskBrief
  return {
    sessionId: row.id,
    appId: row.appId,
    appName: row.appName,
    source: row.source,
    status: row.status,
    providerId: row.providerId,
    model: row.model,
    models: row.models,
    usage: row.usage,
    messageCount: messages?.length ?? row.messageCount,
    startedAt: row.createdAt,
    endedAt: row.updatedAt,
    excerpt: excerpt || undefined,
    ...(messages?.length ? { messages } : {}),
    ...(diagnostics ? { diagnostics } : {}),
    ...(taskBrief !== undefined ? { taskBrief } : {}),
  }
}

export function attachFeedbackLlmTrace(
  snapshot: FeedbackSessionSnapshot,
  sidecar: LlmTraceSidecar | null,
): FeedbackSessionSnapshot {
  if (!sidecar) return snapshot
  const projected = projectCalls(sidecar)
  return {
    ...snapshot,
    llmTrace: redactDeep({
      detailLevel: sidecar.detailLevel,
      prefix: projected.prefix,
      prefixHash: projected.prefixHash,
      calls: projected.calls,
      ...(sidecar.detailLevel === 'events' ? { events: sidecar.events } : {}),
    }) as FeedbackSessionSnapshot['llmTrace'],
  }
}

export function capFeedbackSessionMessages(
  snapshot: FeedbackSessionSnapshot,
  serialize: (next: FeedbackSessionSnapshot) => string,
  maxBytes: number,
): FeedbackSessionSnapshot {
  let messages = snapshot.messages ? [...snapshot.messages] : undefined
  if (!messages?.length) return snapshot
  let truncated = snapshot.truncated === true
  while (
    messages.length > 0 &&
    new TextEncoder().encode(serialize({ ...snapshot, messages })).length > maxBytes
  ) {
    messages.shift()
    truncated = true
  }
  return {
    ...snapshot,
    messages,
    messageCount: messages.length,
    ...(truncated ? { truncated: true } : {}),
  }
}

export function resolveFeedbackSessionPick(input: {
  attach: boolean
  selectedId: string | null
  rows: SessionInspectorRow[]
  appId?: string | null
}):
  | { ok: true; row?: SessionInspectorRow }
  | { ok: false; error: 'needPick' | 'missing' } {
  if (!input.attach) return { ok: true }
  const lockedApp = feedbackLockedAppId(input.appId, null)
  let id = input.selectedId?.trim() || ''
  if (!id && lockedApp) {
    const auto = pickFeedbackSessionRowForApp(input.rows, lockedApp)
    if (auto) return { ok: true, row: auto }
    return { ok: false, error: 'missing' }
  }
  if (!id) return { ok: false, error: 'needPick' }
  const row = input.rows.find((item) => item.id === id)
  if (!row) return { ok: false, error: 'missing' }
  return { ok: true, row }
}

export function resolveFeedbackSessionForPack(input: {
  attach: boolean
  selectedId: string | null
  rows: SessionInspectorRow[]
  appId?: string | null
}):
  | { ok: true; session?: FeedbackSessionSnapshot }
  | { ok: false; error: 'needPick' | 'missing' } {
  const picked = resolveFeedbackSessionPick(input)
  if (picked.ok === false) return picked
  return {
    ok: true,
    ...(picked.row
      ? { session: buildFeedbackSessionSnapshot(picked.row) }
      : {}),
  }
}
