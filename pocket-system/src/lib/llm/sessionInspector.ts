import type { PocketApp, TokenUsage } from '../../types'
import type {
  HarnessChatSession,
  HarnessSessionSource,
} from '../harness/types'
import { sessionTitleFromMessages, toHarnessMessages } from '../harness/messages'
import type { PendingContinue } from '../agent/continueResume'
import type { IssueRecord } from '../diagnostics/issueJournal'
import { addUsage } from './cost.ts'
import {
  buildSessionDiagnostics,
  capInspectorMessages,
  mergeErrorEntries,
  mergeSessionDiagnostics,
  sessionDiagnosticsHasPayload,
  toInspectorMessages,
  type InspectorMessage,
  type SessionDiagnostics,
  type SessionErrorEntry,
} from './sessionDiagnostics.ts'

/** Workspace file bodies that must stay collapsed in session details. */
const FILE_BODY_TOOLS = new Set(['read_file', 'write_file', 'edit_file'])

const TOOL_DETAIL_NAME_RE = /^(?:工具|Tool)\s+(\w+)/m

/**
 * True when `detail` / error raw is a read/write/edit file dump.
 * Session details show the short narrative and hide this until expanded.
 */
export function inspectorShouldCollapseFileBody(
  detail: string | undefined,
  toolName?: string,
): boolean {
  if (!detail?.trim()) return false
  if (toolName && FILE_BODY_TOOLS.has(toolName)) return true
  const name = detail.trim().match(TOOL_DETAIL_NAME_RE)?.[1]
  return Boolean(name && FILE_BODY_TOOLS.has(name))
}

export type SessionInspectorStatus = 'current' | 'completed' | 'archived'

export interface SessionInspectorRow {
  id: string
  title: string
  appId: string
  appName: string
  /** Archived (recently deleted) or missing after purge. */
  appDeleted: boolean
  source: HarnessSessionSource
  status: SessionInspectorStatus
  model?: string
  models?: string[]
  providerId?: string
  usage?: TokenUsage
  messageCount: number
  errorCount: number
  updatedAt: number
  createdAt: number
  excerpt: string
  messages: InspectorMessage[]
  diagnostics?: SessionDiagnostics
  pendingContinue?: PendingContinue | null
  pendingAsk?: PocketApp['pendingAsk']
  taskBrief?: string | null
}

export type InspectorAppPresence = {
  appDeleted: boolean
  /** App name or useful stored title. Never an app id. */
  appName: string
}

/** Same rule as libraryOrg.isArchived — keep this file free of that module. */
function appIsArchived(app: Pick<PocketApp, 'archivedAt'>): boolean {
  return typeof app.archivedAt === 'number' && app.archivedAt > 0
}

function usefulStoredTitle(storedTitle: string): string {
  const stored = storedTitle.trim()
  if (!stored || stored === '未命名会话') return ''
  return stored
}

/** Resolve the app label for a session without falling back to appId. */
export function inspectorAppPresence(
  app: Pick<PocketApp, 'name' | 'archivedAt'> | undefined,
  storedTitle = '',
): InspectorAppPresence {
  const fromApp = app?.name.trim() || ''
  return {
    appDeleted: !app || appIsArchived(app),
    appName: fromApp || usefulStoredTitle(storedTitle),
  }
}

export function formatInspectorAppLabel(
  appName: string,
  appDeleted: boolean,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const name = appName.trim()
  if (!appDeleted) return name
  return name
    ? t('settings.sessions.appDeleted', { name })
    : t('settings.sessions.appDeletedUnknown')
}

/** List / header / picker title. Active apps keep the current name rule. */
export function formatInspectorSessionTitle(
  presence: InspectorAppPresence,
  storedTitle: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (!presence.appDeleted) {
    return resolveInspectorSessionTitle(presence.appName, storedTitle)
  }
  return formatInspectorAppLabel(presence.appName, true, t)
}

export type InspectorSessionListFilter = 'active' | 'deleted'

/** Default list hides deleted-app rows; the deleted entry shows only those. */
export function inspectorSessionListRows(
  rows: readonly SessionInspectorRow[],
  filter: InspectorSessionListFilter,
): SessionInspectorRow[] {
  return rows.filter((row) =>
    filter === 'deleted' ? row.appDeleted : !row.appDeleted,
  )
}

/** Recorded id only — empty / whitespace is missing, not a default. */
export function recordedSessionId(value?: string): string | undefined {
  const key = value?.trim()
  return key || undefined
}

/** Provider display name from the recorded id; empty string if never recorded. */
export function inspectorProviderLabel(
  providerId: string | undefined,
  providers: Array<{ id: string; name: string }>,
): string {
  const id = recordedSessionId(providerId)
  if (!id) return ''
  return providers.find((p) => p.id === id)?.name || id
}

/** List / header title: prefer the app name shown in Session details. */
export function resolveInspectorSessionTitle(
  appName: string,
  storedTitle = '',
): string {
  const name = appName.trim()
  if (name) return name
  const stored = storedTitle.trim()
  if (stored && stored !== '未命名会话') return stored
  return stored
}

export type SessionRunIdentityFields = {
  sessionModel?: string
  sessionModels?: string[]
  sessionProviderId?: string
}

/**
 * Stamp the model this run dispatched — not the loop/native return.
 * Empty dispatch keeps the previous recording.
 */
export function sessionIdentityFromDispatch(
  prev: SessionRunIdentityFields | undefined,
  dispatch: { model?: string; providerId?: string },
): SessionRunIdentityFields {
  const model = recordedSessionId(dispatch.model)
  const providerId = recordedSessionId(dispatch.providerId)
  return {
    sessionModel: model || prev?.sessionModel,
    sessionModels: rememberSessionModels(prev?.sessionModels, model),
    sessionProviderId: providerId || prev?.sessionProviderId,
  }
}

/** Unique model ids; last argument / last list entry is the newest. */
export function rememberSessionModels(
  prev: string[] | undefined,
  model?: string,
): string[] | undefined {
  const key = model?.trim()
  if (!key) return prev?.length ? prev : undefined
  if (!prev?.length) return [key]
  if (prev[prev.length - 1] === key) return prev
  const rest = prev.filter((id) => id !== key)
  return [...rest, key]
}

/** Fold lists in order, then pin `last` as newest. */
export function rememberSessionModelList(
  prev: string[] | undefined,
  next?: string[],
  last?: string,
): string[] | undefined {
  let out = prev
  for (const id of next || []) {
    out = rememberSessionModels(out, id)
  }
  return rememberSessionModels(out, last)
}

export function cacheHitRate(usage: TokenUsage): number | null {
  if (
    usage.cacheHitTokens === undefined &&
    usage.cacheMissTokens === undefined
  ) {
    return null
  }
  const hit = usage.cacheHitTokens ?? 0
  const miss = usage.cacheMissTokens ?? 0
  const denom = hit + miss
  if (denom <= 0) return null
  return hit / denom
}

export function formatCacheHitRate(usage: TokenUsage): string | null {
  const rate = cacheHitRate(usage)
  if (rate === null) return null
  return `${Math.round(rate * 100)}%`
}

export function sumInspectorUsage(
  rows: Array<Pick<SessionInspectorRow, 'usage'>>,
): TokenUsage | null {
  let total: TokenUsage | null = null
  for (const row of rows) {
    if (!row.usage) continue
    total = total ? addUsage(total, row.usage) : row.usage
  }
  return total
}

function excerptFromMessages(
  messages: Array<{ role: string; content: string }>,
): string {
  const firstUser = messages.find((m) => m.role === 'user')
  const text = (firstUser?.content || messages[0]?.content || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return ''
  return text.length > 80 ? `${text.slice(0, 80)}…` : text
}

function journalErrorsForApp(
  issues: IssueRecord[] | undefined,
  appId: string,
  createdAt: number,
  updatedAt: number,
): SessionErrorEntry[] {
  if (!issues?.length) return []
  const start = createdAt > 0 ? createdAt - 60_000 : 0
  const end = updatedAt > 0 ? updatedAt + 60_000 : Number.MAX_SAFE_INTEGER
  const out: SessionErrorEntry[] = []
  for (const issue of issues) {
    if (issue.appId && issue.appId !== appId) continue
    if (!issue.appId) continue
    if (issue.ts < start || issue.ts > end) continue
    const text = (issue.message || issue.formatted || '').trim()
    if (!text) continue
    const source: SessionErrorEntry['source'] =
      issue.kind === 'preview_runtime' || issue.kind === 'app_runtime'
        ? 'preview'
        : issue.kind === 'agent_loop'
          ? 'agent'
          : 'journal'
    out.push({
      at: issue.ts,
      source,
      text: text.replace(/\s+/g, ' ').slice(0, 400),
      ...(issue.formatted && issue.formatted !== issue.message
        ? { raw: issue.formatted.slice(0, 8000) }
        : issue.stack
          ? { raw: issue.stack.slice(0, 8000) }
          : {}),
    })
  }
  return out
}

function withRowDiagnostics(
  row: SessionInspectorRow,
  extraErrors?: SessionErrorEntry[],
): SessionInspectorRow {
  const merged = mergeSessionDiagnostics(row.diagnostics, {
    errors: mergeErrorEntries(row.diagnostics?.errors, extraErrors),
    stop: row.diagnostics?.stop,
    lastAsk: row.diagnostics?.lastAsk,
    taskBrief: row.diagnostics?.taskBrief,
    llmUserTurn: row.diagnostics?.llmUserTurn,
    harness: row.diagnostics?.harness,
  })
  const errorCount = merged?.errors.length ?? 0
  return {
    ...row,
    diagnostics: merged,
    errorCount,
  }
}

function liveAppHasSession(app: PocketApp): boolean {
  return Boolean(
    app.messages.length ||
      app.sessionUsage ||
      app.sessionModel ||
      app.sessionProviderId ||
      app.harnessSession ||
      app.pendingContinue ||
      app.pendingAsk ||
      sessionDiagnosticsHasPayload(app.sessionDiagnostics),
  )
}

function rowFromHarness(
  session: HarnessChatSession,
  presence: InspectorAppPresence,
  status: SessionInspectorStatus,
): SessionInspectorRow {
  const messages = capInspectorMessages(
    toInspectorMessages(
      session.inspectorMessages?.length
        ? session.inspectorMessages
        : session.messages,
    ),
  )
  const diagnostics = session.diagnostics
  return {
    id: session.id,
    title: resolveInspectorSessionTitle(presence.appName, session.title),
    appId: session.appId,
    appName: presence.appName,
    appDeleted: presence.appDeleted,
    source: session.source,
    status,
    model: recordedSessionId(session.model),
    models: session.models,
    providerId: recordedSessionId(session.providerId),
    usage: session.usage,
    messageCount: messages.length,
    errorCount: diagnostics?.errors.length ?? 0,
    updatedAt: session.updatedAt,
    createdAt: session.createdAt,
    excerpt: excerptFromMessages(messages),
    messages,
    ...(diagnostics ? { diagnostics } : {}),
    ...(diagnostics?.taskBrief !== undefined
      ? { taskBrief: diagnostics.taskBrief }
      : {}),
  }
}

function rowFromLiveApp(app: PocketApp): SessionInspectorRow {
  const messages = capInspectorMessages(toInspectorMessages(app.messages))
  const storedTitle = sessionTitleFromMessages(
    toHarnessMessages(app.messages),
    '',
  )
  const presence = inspectorAppPresence(app, storedTitle)
  const title = resolveInspectorSessionTitle(presence.appName, storedTitle)
  const diagnostics = buildSessionDiagnostics({
    prev: app.sessionDiagnostics,
    messages: app.messages,
    pendingContinue: app.pendingContinue,
    pendingAsk: app.pendingAsk,
    taskBrief: app.taskBrief,
  })
  return {
    id: app.harnessSession?.id || `live:${app.id}`,
    title,
    appId: app.id,
    appName: presence.appName,
    appDeleted: presence.appDeleted,
    source: 'studio',
    status: 'current',
    model: recordedSessionId(app.sessionModel),
    models: app.sessionModels,
    providerId: recordedSessionId(app.sessionProviderId),
    usage: app.sessionUsage,
    messageCount: messages.length,
    errorCount: diagnostics.errors.length,
    updatedAt: app.updatedAt,
    createdAt: app.createdAt,
    excerpt: excerptFromMessages(messages),
    messages,
    diagnostics,
    pendingContinue: app.pendingContinue ?? null,
    pendingAsk: app.pendingAsk ?? null,
    taskBrief: app.taskBrief ?? diagnostics.taskBrief,
  }
}

function mergeLiveOntoHarness(
  archived: SessionInspectorRow,
  live: SessionInspectorRow,
): SessionInspectorRow {
  const models = rememberSessionModels(
    rememberSessionModels(archived.models, archived.model),
    live.model,
  )
  const liveModels = live.models || []
  let mergedModels = models
  for (const id of liveModels) {
    mergedModels = rememberSessionModels(mergedModels, id)
  }
  const diagnostics = mergeSessionDiagnostics(
    archived.diagnostics,
    live.diagnostics,
  )
  const messages = live.messages.length ? live.messages : archived.messages
  return {
    ...archived,
    title: live.title || archived.title,
    appName: live.appName || archived.appName,
    appDeleted: live.appDeleted,
    status: 'current',
    model: recordedSessionId(live.model) || archived.model,
    models: mergedModels,
    providerId: recordedSessionId(live.providerId) || archived.providerId,
    usage: live.usage || archived.usage,
    messageCount: messages.length || archived.messageCount,
    errorCount: diagnostics?.errors.length ?? live.errorCount ?? archived.errorCount,
    updatedAt: Math.max(live.updatedAt, archived.updatedAt),
    excerpt: live.excerpt || archived.excerpt,
    messages,
    ...(diagnostics ? { diagnostics } : {}),
    pendingContinue: live.pendingContinue ?? archived.pendingContinue,
    pendingAsk: live.pendingAsk ?? archived.pendingAsk,
    taskBrief:
      live.taskBrief !== undefined ? live.taskBrief : archived.taskBrief,
  }
}

/** Latest completed Studio row for this app (not archived). */
function latestCompletedStudioRow(
  rows: Iterable<SessionInspectorRow>,
  appId: string,
): SessionInspectorRow | undefined {
  let best: SessionInspectorRow | undefined
  for (const row of rows) {
    if (row.appId !== appId || row.source !== 'studio') continue
    if (row.status !== 'completed') continue
    if (!best || row.updatedAt > best.updatedAt) best = row
  }
  return best
}

/** Keys the inspector must try: row id, live alias, other sessions of the same app. */
export function llmTraceCandidateIds(
  row: Pick<SessionInspectorRow, 'id' | 'appId'>,
  sameAppSessionIds: readonly string[] = [],
): string[] {
  const ids: string[] = []
  const push = (raw: string) => {
    const id = raw.trim()
    if (id && !ids.includes(id)) ids.push(id)
  }
  push(row.id)
  for (const id of sameAppSessionIds) push(id)
  if (row.appId.trim()) push(`live:${row.appId.trim()}`)
  return ids
}

/** Merge live Studio apps with harness archives; current wins on the same id. */
export function collectSessionInspectorRows(input: {
  apps: PocketApp[]
  sessions: HarnessChatSession[]
  issues?: IssueRecord[]
}): SessionInspectorRow[] {
  const appById = new Map(input.apps.map((app) => [app.id, app]))
  const byId = new Map<string, SessionInspectorRow>()

  for (const session of input.sessions) {
    byId.set(
      session.id,
      rowFromHarness(
        session,
        inspectorAppPresence(appById.get(session.appId), session.title),
        session.status,
      ),
    )
  }

  for (const app of input.apps) {
    if (!liveAppHasSession(app)) continue
    const live = rowFromLiveApp(app)
    const existing = byId.get(live.id)
    if (existing) {
      byId.set(live.id, mergeLiveOntoHarness(existing, live))
      continue
    }
    const completed =
      app.harnessSession?.id
        ? undefined
        : latestCompletedStudioRow(byId.values(), app.id)
    if (completed) {
      byId.set(completed.id, mergeLiveOntoHarness(completed, live))
    } else {
      byId.set(live.id, live)
    }
  }

  return [...byId.values()]
    .map((row) =>
      withRowDiagnostics(
        row,
        journalErrorsForApp(
          input.issues,
          row.appId,
          row.createdAt,
          row.updatedAt,
        ),
      ),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt)
}
