import { getApp } from '../db'
import { parseSessionStatUsage } from '../cloud/sessionStats.ts'
import { flattenToText, type MessageContent } from '../llm/messageContent.ts'
import {
  buildHarnessRulesBlock,
  insertHarnessSystemMessageBeforeLastUser,
} from './inject'
import { archiveAiChatSession } from './sessionOps'
import { selectRelevantHarnessRules } from './search'
import { listEnabledHarnessRules, listHarnessSessions } from './store'

export type HarnessBridgeMethod =
  | 'archiveSession'
  | 'listRules'
  | 'updateRule'
  | 'deleteRule'
  | 'listSessions'
  | 'getEnabledRulesText'

export interface HarnessBridgeRequest {
  source: 'sepzap-harness'
  type: 'request'
  id: number
  method: HarnessBridgeMethod
  params?: Record<string, unknown>
}

export function isHarnessBridgeRequest(
  data: unknown,
): data is HarnessBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as HarnessBridgeRequest
  return (
    d.source === 'sepzap-harness' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

/** Sessions visible to a light-app iframe (own appId only). */
export function filterSessionsForCallerApp<T extends { appId: string }>(
  sessions: T[],
  appId: string,
): T[] {
  return sessions.filter((s) => s.appId === appId)
}

/**
 * Iframe must not list/mutate global harness rules (host Settings only).
 * Host injection of rules into ai-chat still uses store.ts directly.
 */
export const HARNESS_RULES_HOST_ONLY =
  'harness_rules_host_only: 规则仅可在设置 → Harness 中由宿主管理，轻应用不可列出或修改全局规则'

export async function handleHarnessBridgeRequest(
  appId: string,
  req: HarnessBridgeRequest,
): Promise<unknown> {
  switch (req.method) {
    case 'archiveSession': {
      const raw = req.params ?? {}
      const messages = Array.isArray(raw.messages) ? raw.messages : []
      const normalized = messages
        .filter(
          (m): m is { role: string; content: string } =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof (m as { role?: unknown }).role === 'string' &&
            typeof (m as { content?: unknown }).content === 'string',
        )
        .map((m) => ({ role: m.role, content: m.content }))
      if (!normalized.length) {
        return { ok: true, empty: true }
      }
      const host = await getApp(appId)
      const models = Array.isArray(raw.models)
        ? raw.models.filter(
            (m): m is string => typeof m === 'string' && m.trim().length > 0,
          )
        : undefined
      const result = await archiveAiChatSession({
        appId,
        messages: normalized,
        sessionId:
          typeof raw.sessionId === 'string' ? raw.sessionId : undefined,
        analyzedThrough:
          typeof raw.analyzedThrough === 'number'
            ? raw.analyzedThrough
            : undefined,
        title: typeof raw.title === 'string' ? raw.title : undefined,
        usage: parseSessionStatUsage(raw.usage) ?? host?.sessionUsage,
        model:
          typeof raw.model === 'string' ? raw.model : host?.sessionModel,
        models: models?.length ? models : host?.sessionModels,
        providerId:
          typeof raw.providerId === 'string'
            ? raw.providerId
            : host?.sessionProviderId,
        appName: host?.name,
      })
      return {
        ok: true,
        sessionId: result.sessionId,
        analyzed: result.evolve.analyzed,
        addedOrMerged: result.evolve.addedOrMerged,
        error: result.evolve.error,
      }
    }
    case 'listRules':
      // Do not return global rules to iframe
      return []
    case 'listSessions':
      return filterSessionsForCallerApp(await listHarnessSessions(), appId)
    case 'getEnabledRulesText':
      // Host injects rules via maybeInjectHarnessIntoCapabilityArgs; iframe gets nothing
      return { text: '' }
    case 'updateRule':
      throw new Error(HARNESS_RULES_HOST_ONLY)
    case 'deleteRule':
      throw new Error(HARNESS_RULES_HOST_ONLY)
    default:
      throw new Error(`未知 harness 方法：${String((req as HarnessBridgeRequest).method)}`)
  }
}

/** Whether this app should receive auto-injected harness rules on sepzok-llm. */
export async function isAiChatApp(appId: string): Promise<boolean> {
  const app = await getApp(appId)
  return app?.presetId === 'ai-chat'
}

type ChatMessageRow = { role: string; content: MessageContent }

function normalizeCapabilityMessage(m: unknown): ChatMessageRow {
  if (!m || typeof m !== 'object') return { role: '', content: '' }
  const row = m as { role?: unknown; content?: unknown }
  const role = typeof row.role === 'string' ? row.role : ''
  const content = row.content
  if (typeof content === 'string') {
    return { role, content }
  }
  if (content == null) {
    return { role, content: '' }
  }
  if (Array.isArray(content)) {
    // Preserve multimodal parts for the LLM; do not wipe to ''.
    return { role, content: content as MessageContent }
  }
  return { role, content: '' }
}

/**
 * For ai-chat → sepzok-llm chat_completions, inject relevant harness rules
 * before the last user turn (never unshift). Strips stale harness rows when none match.
 * Multimodal content parts are preserved; rule search uses flattened text only.
 */
export async function maybeInjectHarnessIntoCapabilityArgs(
  appId: string,
  connectionId: string,
  name: string,
  args: unknown,
): Promise<unknown> {
  if (connectionId !== 'sepzok-llm' || name !== 'chat_completions') {
    return args
  }
  if (!(await isAiChatApp(appId))) return args

  const base =
    args && typeof args === 'object' ? { ...(args as Record<string, unknown>) } : {}
  const body =
    base.body && bodyIsObject(base.body)
      ? { ...(base.body as Record<string, unknown>) }
      : {}
  const rawMessages = Array.isArray(body.messages) ? body.messages : []
  const messages: ChatMessageRow[] = rawMessages.map(normalizeCapabilityMessage)

  const [rules, sessions] = await Promise.all([
    listEnabledHarnessRules(),
    listHarnessSessions(),
  ])
  const relevant = selectRelevantHarnessRules({
    messages: messages.map((m) => ({
      role: m.role,
      content: flattenToText(m.content),
    })),
    audience: 'ai-chat',
    limit: 3,
    rules,
    sessions,
  })
  const block = buildHarnessRulesBlock(relevant).trim()
  body.messages = insertHarnessSystemMessageBeforeLastUser(messages, block)
  base.body = body
  return base
}

function bodyIsObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object'
}
