/**
 * Usage and model go up only when Share Diagnostics is on.
 * Transcript and harness rules go up only when Share Session Content
 * (full-v1 scope), Share Diagnostics, and both consent tokens are on —
 * and only for completed / archived sessions (or the rules snapshot).
 */
import type { PocketApp, TokenUsage } from '../../types.ts'
import { redactDeep } from '../diagnostics/redact.ts'
import type { HarnessRule } from '../harness/types.ts'
import { inspectorShouldCollapseFileBody } from '../llm/sessionInspector.ts'
import type {
  InspectorMessage,
  SessionDiagnostics,
} from '../llm/sessionDiagnostics.ts'
import {
  getCloudSessionToken,
  getStoredDiagnosticConsentToken,
  getStoredSessionDetailsConsentToken,
} from './prefs.ts'
import {
  canUploadDiagnosticsToHost,
  isExperienceImproveEnabled,
  isOnlineServiceActive,
  isSessionDetailsEnabled,
} from './serviceProfile.ts'

export type SessionStatStatus = 'current' | 'completed' | 'archived'
export type SessionStatSource = 'studio' | 'ai-chat'

export const HARNESS_RULES_SESSION_ID = 'harness-rules'
export const SESSION_STAT_BODY_MAX_BYTES = 1_500_000

export type SessionStatRule = {
  id: string
  title: string
  body: string
  enabled: boolean
  audience?: string
  category?: string
  sourceSessionIds: string[]
  sourceAppId?: string
  createdAt: number
  updatedAt: number
}

export type SessionStatPayload = {
  sessionId: string
  appId: string
  appName?: string
  source: SessionStatSource
  status: SessionStatStatus
  providerId?: string
  model?: string
  models?: string[]
  usage?: TokenUsage
  messageCount: number
  startedAt?: number
  endedAt?: number
  includeContent?: boolean
  consentToken?: string
  sessionDetailsConsentToken?: string
  excerpt?: string
  messages?: InspectorMessage[]
  diagnostics?: SessionDiagnostics
  rules?: SessionStatRule[]
  truncated?: boolean
}

export function canReportSessionStat(): boolean {
  try {
    return (
      isExperienceImproveEnabled() &&
      isOnlineServiceActive() &&
      Boolean(getCloudSessionToken())
    )
  } catch {
    return false
  }
}

export function canIncludeSessionContent(): boolean {
  try {
    return (
      isSessionDetailsEnabled() &&
      canUploadDiagnosticsToHost() &&
      Boolean(getStoredDiagnosticConsentToken()) &&
      Boolean(getStoredSessionDetailsConsentToken())
    )
  } catch {
    return false
  }
}

export function liveSessionIdForApp(appId: string): string {
  return `live:${appId}`
}

export function sessionIdForApp(app: PocketApp): string {
  return app.harnessSession?.id?.trim() || liveSessionIdForApp(app.id)
}

export function shouldAttachSessionStatBody(
  status: SessionStatStatus,
  sessionId: string,
): boolean {
  if (sessionId.trim() === HARNESS_RULES_SESSION_ID) return true
  return status === 'completed' || status === 'archived'
}

export function parseSessionStatUsage(raw: unknown): TokenUsage | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const num = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? v : undefined
  const promptTokens = num(o.promptTokens) ?? 0
  const completionTokens = num(o.completionTokens) ?? 0
  const totalTokens = num(o.totalTokens) ?? promptTokens + completionTokens
  const cacheHitTokens = num(o.cacheHitTokens)
  const cacheMissTokens = num(o.cacheMissTokens)
  const costCny = num(o.costCny)
  const completionMs = num(o.completionMs)
  const promptUnknown = o.promptUnknown === true
  if (
    !promptTokens &&
    !completionTokens &&
    !totalTokens &&
    cacheHitTokens == null &&
    cacheMissTokens == null &&
    costCny == null &&
    completionMs == null &&
    !promptUnknown
  ) {
    return undefined
  }
  return {
    promptTokens,
    completionTokens,
    totalTokens,
    ...(cacheHitTokens != null ? { cacheHitTokens } : {}),
    ...(cacheMissTokens != null ? { cacheMissTokens } : {}),
    ...(costCny != null ? { costCny } : {}),
    ...(completionMs != null ? { completionMs } : {}),
    ...(promptUnknown ? { promptUnknown: true } : {}),
  }
}

export function firstUserExcerpt(messages: Array<{ role: string; content: string }>): string {
  const row = messages.find((m) => m.role === 'user' && m.content.trim())
  return row ? row.content.trim().slice(0, 80) : ''
}

export function serializeSessionStatRules(rules: HarnessRule[]): SessionStatRule[] {
  return (redactDeep(
    rules.map((rule) => ({
      id: rule.id,
      title: rule.title,
      body: rule.body,
      enabled: rule.enabled,
      ...(rule.audience ? { audience: rule.audience } : {}),
      ...(rule.category ? { category: rule.category } : {}),
      sourceSessionIds: [...rule.sourceSessionIds],
      ...(rule.sourceAppId ? { sourceAppId: rule.sourceAppId } : {}),
      createdAt: rule.createdAt,
      updatedAt: rule.updatedAt,
    })),
  ) as SessionStatRule[])
}

function collapseInspectorForUpload(messages: InspectorMessage[]): InspectorMessage[] {
  return messages.map((row) => {
    if (!inspectorShouldCollapseFileBody(row.detail)) return row
    const next = { ...row }
    delete next.detail
    return next
  })
}

function capSessionStatBody<T extends { messages?: InspectorMessage[] }>(
  body: T,
): T & { truncated?: boolean } {
  let messages = body.messages ? [...body.messages] : undefined
  let truncated = false
  const pack = () => JSON.stringify({ ...body, messages })
  while (
    messages &&
    messages.length > 0 &&
    pack().length > SESSION_STAT_BODY_MAX_BYTES
  ) {
    messages.shift()
    truncated = true
  }
  return {
    ...body,
    ...(messages ? { messages } : {}),
    ...(truncated ? { truncated: true } : {}),
  }
}

export function buildSessionStatPayload(input: {
  sessionId: string
  appId: string
  appName?: string
  source?: SessionStatSource
  status: SessionStatStatus
  providerId?: string
  model?: string
  models?: string[]
  usage?: TokenUsage
  messages?: Array<{ role: string; content: string }>
  inspectorMessages?: InspectorMessage[]
  diagnostics?: SessionDiagnostics
  rules?: HarnessRule[]
  startedAt?: number
  endedAt?: number
}): SessionStatPayload {
  const includeContent = canIncludeSessionContent()
  const attachBody =
    includeContent && shouldAttachSessionStatBody(input.status, input.sessionId)
  const excerpt = includeContent
    ? firstUserExcerpt(input.messages || input.inspectorMessages || [])
    : ''
  let consentToken: string | undefined
  let sessionDetailsConsentToken: string | undefined
  if (includeContent) {
    try {
      consentToken = getStoredDiagnosticConsentToken() || undefined
      sessionDetailsConsentToken =
        getStoredSessionDetailsConsentToken() || undefined
    } catch {
      consentToken = undefined
      sessionDetailsConsentToken = undefined
    }
  }
  const payload: SessionStatPayload = {
    sessionId: input.sessionId,
    appId: input.appId,
    appName: input.appName,
    source: input.source || 'studio',
    status: input.status,
    providerId: input.providerId,
    model: input.model,
    models: input.models,
    usage: input.usage,
    messageCount:
      input.inspectorMessages?.length ?? input.messages?.length ?? 0,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    includeContent,
    consentToken,
    sessionDetailsConsentToken,
    excerpt: excerpt || undefined,
  }
  if (!attachBody) return payload
  const rawMessages = input.inspectorMessages?.length
    ? input.inspectorMessages
    : input.messages?.length
      ? input.messages
      : undefined
  const messages = rawMessages
    ? (redactDeep(collapseInspectorForUpload(rawMessages)) as InspectorMessage[])
    : undefined
  const diagnostics = input.diagnostics
    ? (redactDeep(input.diagnostics) as SessionDiagnostics)
    : undefined
  const rules = input.rules?.length
    ? serializeSessionStatRules(input.rules)
    : undefined
  const body = capSessionStatBody({
    ...(messages?.length ? { messages } : {}),
    ...(diagnostics ? { diagnostics } : {}),
    ...(rules?.length ? { rules } : {}),
  })
  return { ...payload, ...body }
}

export function buildAppSessionStatPayload(
  app: PocketApp,
  status: SessionStatStatus,
): SessionStatPayload {
  return buildSessionStatPayload({
    sessionId: sessionIdForApp(app),
    appId: app.id,
    appName: app.name,
    source: 'studio',
    status,
    providerId: app.sessionProviderId,
    model: app.sessionModel,
    models: app.sessionModels,
    usage: app.sessionUsage,
    messages: app.messages,
  })
}

export function buildHarnessRulesSnapshotPayload(
  rules: HarnessRule[],
): SessionStatPayload {
  return buildSessionStatPayload({
    sessionId: HARNESS_RULES_SESSION_ID,
    appId: HARNESS_RULES_SESSION_ID,
    appName: '规则快照',
    source: 'studio',
    status: 'current',
    rules,
  })
}

/** Fire-and-forget. No-op when unsigned / offline / session-details off. Never throws. */
export function reportSessionStat(payload: SessionStatPayload): void {
  try {
    if (!canReportSessionStat()) return
  } catch {
    return
  }
  if (!payload.sessionId.trim()) return
  void import('./auth.ts')
    .then(({ businessProvider }) =>
      businessProvider().businessApi<{ ok: boolean; id?: string }>(
        'account',
        '/v1/session-stats/report',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      ),
    )
    .then((data) => {
      void import('../diagnostics/cloudUploadLedger.ts')
        .then(({ recordCloudUpload }) => {
          const hasMessages = Boolean(payload.messages?.length)
          const hasThinking = Boolean(
            payload.messages?.some((m) => m.kind === 'thinking'),
          )
          recordCloudUpload({
            channel: 'session_stats',
            cloudId: typeof data?.id === 'string' ? data.id : undefined,
            appId: payload.appId,
            appName: payload.appName,
            sessionId: payload.sessionId,
            categories: hasMessages
              ? [
                  'messages',
                  ...(hasThinking ? (['thinking'] as const) : []),
                  ...(payload.diagnostics?.errors?.length
                    ? (['errors'] as const)
                    : []),
                ]
              : ['usage_only'],
            summary: hasMessages
              ? `${payload.appName || payload.appId || 'session'} · content`
              : `${payload.appName || payload.appId || 'session'} · usage`,
            truncated: payload.truncated === true,
          })
        })
        .catch(() => {
          /* ledger optional */
        })
    })
    .catch(() => {
      /* telemetry — do not block Studio */
    })
}

export function reportAppSessionStat(
  app: PocketApp,
  status: SessionStatStatus,
): void {
  reportSessionStat(buildAppSessionStatPayload(app, status))
}
