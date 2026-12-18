import type { ChatCompletionMessage } from '../chatClient.ts'
import { flattenToText, type MessageContent } from '../llm/messageContent.ts'

/**
 * Tools that leave the home conversation. Only these are written back onto
 * the assistant bubble and replayed, so the next turn sees the call that
 * actually moved the page. Read-only tools stay out: a replay without their
 * payload would look like the data was already known.
 */
export const HOST_CHAT_LEAVING_TOOLS = [
  'open_app',
  'edit_app',
  'organize_apps',
  'navigate_host',
  'propose_app_mutations',
] as const

export type HostChatLeavingTool = (typeof HOST_CHAT_LEAVING_TOOLS)[number]

export type HostChatActionRecord =
  | { tool: 'list_apps'; count: number }
  | { tool: 'open_app'; appId: string; name?: string }
  | { tool: 'edit_app'; appId: string; name?: string; seedDraft?: string }
  | { tool: 'organize_apps'; request?: string }
  | {
      tool: 'navigate_host'
      destination: string
      seedDraft?: string
      ideaHandoff?: boolean
    }
  | { tool: 'get_account_quota' }
  | { tool: 'propose_app_mutations'; count: number }

const LEAVING: ReadonlySet<string> = new Set(HOST_CHAT_LEAVING_TOOLS)

export type HostHistoryTurn = {
  role: 'user' | 'assistant'
  content: MessageContent
  hostActions?: HostChatActionRecord[]
}

export type HostHistoryMessage =
  | {
      role: 'user' | 'assistant'
      content: MessageContent
      tool_calls?: ChatCompletionMessage['tool_calls']
    }
  | { role: 'tool'; tool_call_id: string; content: string }

function optionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text ? text : undefined
}

function finiteCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function parseHostChatAction(value: unknown): HostChatActionRecord | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const row = value as Record<string, unknown>
  switch (row.tool) {
    case 'list_apps': {
      const count = finiteCount(row.count)
      return count == null ? undefined : { tool: 'list_apps', count }
    }
    case 'open_app': {
      const appId = optionalText(row.appId)
      if (!appId) return undefined
      const name = optionalText(row.name)
      return name ? { tool: 'open_app', appId, name } : { tool: 'open_app', appId }
    }
    case 'edit_app': {
      const appId = optionalText(row.appId)
      if (!appId) return undefined
      const name = optionalText(row.name)
      const seedDraft = optionalText(row.seedDraft)
      return {
        tool: 'edit_app',
        appId,
        ...(name ? { name } : {}),
        ...(seedDraft ? { seedDraft } : {}),
      }
    }
    case 'organize_apps': {
      const request = optionalText(row.request)
      return request ? { tool: 'organize_apps', request } : { tool: 'organize_apps' }
    }
    case 'navigate_host': {
      const destination = optionalText(row.destination)
      if (!destination) return undefined
      const seedDraft = optionalText(row.seedDraft)
      return {
        tool: 'navigate_host',
        destination,
        ...(seedDraft ? { seedDraft } : {}),
        ...(row.ideaHandoff === true ? { ideaHandoff: true } : {}),
      }
    }
    case 'get_account_quota':
      return { tool: 'get_account_quota' }
    case 'propose_app_mutations': {
      const count = finiteCount(row.count)
      return count == null ? undefined : { tool: 'propose_app_mutations', count }
    }
    default:
      return undefined
  }
}

/** Drop unknown or incomplete rows. Empty input stays absent. */
export function hostChatActionsFromUnknown(
  value: unknown,
): HostChatActionRecord[] | undefined {
  if (!Array.isArray(value)) return undefined
  const actions: HostChatActionRecord[] = []
  for (const row of value) {
    const parsed = parseHostChatAction(row)
    if (parsed) actions.push(parsed)
  }
  return actions.length ? actions : undefined
}

export function hostActionsToRemember(
  actions: readonly HostChatActionRecord[] | undefined,
): HostChatActionRecord[] | undefined {
  if (!actions?.length) return undefined
  const kept = actions.filter((action) => LEAVING.has(action.tool))
  return kept.length ? kept : undefined
}

function toolArguments(action: HostChatActionRecord): string {
  switch (action.tool) {
    case 'navigate_host':
      return JSON.stringify({
        destination: action.destination,
        ...(action.seedDraft ? { seedDraft: action.seedDraft } : {}),
        ...(action.ideaHandoff ? { ideaHandoff: true } : {}),
      })
    case 'edit_app':
      return JSON.stringify({
        appId: action.appId,
        ...(action.name ? { name: action.name } : {}),
        ...(action.seedDraft ? { seedDraft: action.seedDraft } : {}),
      })
    case 'open_app':
      return JSON.stringify({
        appId: action.appId,
        ...(action.name ? { name: action.name } : {}),
      })
    case 'organize_apps':
      return JSON.stringify(action.request ? { request: action.request } : {})
    case 'list_apps':
      return JSON.stringify({})
    case 'get_account_quota':
      return JSON.stringify({})
    case 'propose_app_mutations':
      return JSON.stringify({})
  }
}

function toolResult(action: HostChatActionRecord): string {
  switch (action.tool) {
    case 'navigate_host':
      return JSON.stringify({
        ok: true,
        destination: action.destination,
        ...(action.seedDraft ? { seedDraft: action.seedDraft } : {}),
        ...(action.ideaHandoff ? { ideaHandoff: true } : {}),
      })
    case 'open_app':
    case 'edit_app':
      return JSON.stringify({
        ok: true,
        appId: action.appId,
        ...(action.name ? { name: action.name } : {}),
      })
    case 'organize_apps':
      return JSON.stringify({
        ok: true,
        ...(action.request ? { request: action.request } : {}),
      })
    case 'propose_app_mutations':
      return JSON.stringify({ ok: true, count: action.count })
    case 'list_apps':
      return JSON.stringify({ ok: true, count: action.count })
    case 'get_account_quota':
      return JSON.stringify({ ok: true })
  }
}

/**
 * Replay stored leaving-tool calls beside the assistant sentence.
 * A later turn then sees that “已进入创建” came with navigate_host,
 * not from the sentence alone.
 */
export function expandHostAssistantHistory(
  turns: readonly HostHistoryTurn[],
): HostHistoryMessage[] {
  const messages: HostHistoryMessage[] = []
  turns.forEach((turn, turnIndex) => {
    const actions =
      turn.role === 'assistant' ? hostActionsToRemember(turn.hostActions) : undefined
    if (!actions?.length) {
      messages.push({ role: turn.role, content: turn.content })
      return
    }
    messages.push({
      role: 'assistant',
      content: turn.content,
      tool_calls: actions.map((action, actionIndex) => ({
        id: `host_${turnIndex}_${actionIndex}`,
        type: 'function' as const,
        function: {
          name: action.tool,
          arguments: toolArguments(action),
        },
      })),
    })
    actions.forEach((action, actionIndex) => {
      messages.push({
        role: 'tool',
        tool_call_id: `host_${turnIndex}_${actionIndex}`,
        content: toolResult(action),
      })
    })
  })
  return messages
}

const CREATE_ASK_ZH =
  /(?:做|写|搞|弄|生成)(?:一个|个)|来一个|新建|创建(?!账号|口令|密码)/
const CREATE_ASK_EN =
  /\b(?:make|build|create)\s+(?:me\s+)?(?:a|an|the)\s+(?!account\b)/i

/** User is asking to make something, not mentioning 创建 inside another chore. */
export function userWantsCreate(text: string): boolean {
  const spaced = text.trim()
  return CREATE_ASK_ZH.test(spaced.replace(/\s+/g, '')) || CREATE_ASK_EN.test(spaced)
}

const DID_NOT_ENTER =
  /^(?:还是|还)?(?:没|没有)(?:进入|打开|跳转|进去)|^页面(?:还是|还)?(?:没|没有)/
const DID_NOT_ENTER_EN =
  /^(?:(?:it|still) )?(?:didn't|did not|have not|haven't) (?:enter|open|go)\b|^(?:still )?not (?:in|opened)\b/i

export function isDidNotEnterComplaint(text: string): boolean {
  const trimmed = text.trim()
  return (
    DID_NOT_ENTER.test(trimmed.replace(/\s+/g, '')) ||
    DID_NOT_ENTER_EN.test(trimmed)
  )
}

/**
 * The sentence asserts the create surface was opened.
 * Quoted 「创建」 must be the whole name, so 「创建灵感」 does not match.
 */
export function claimsCreateEntryDone(text: string): boolean {
  const raw = text.trim()
  if (!raw) return false
  if (/[？?]/.test(raw) && /如果|会怎样|要不要|是不是|\bif\b/i.test(raw)) return false
  const flat = raw.replace(/\s+/g, '')
  if (/已(?:经)?(?:重新)?进入[「『"“]创建[」』"”]/.test(flat)) return true
  if (/已(?:经)?(?:重新)?进入创建(?:[，。！,.、]|$)/.test(flat)) return true
  if (/已(?:经)?(?:重新)?(?:跳到|打开了?)[「『"“]?创建/.test(flat)) return true
  if (/描述框(?:里)?(?:已经)?填(?:好了|上了|了)/.test(flat)) return true
  if (/描述框(?:里)?是[「『"“]/.test(flat)) return true
  if (/\b(?:opened|entered)\s+[“"']?create\b/i.test(raw)) return true
  if (
    /\bdescription (?:box|field) (?:is now|is filled|has been filled|now (?:says|contains))\b/i.test(
      raw,
    )
  ) {
    return true
  }
  return false
}

function userTexts(turns: readonly HostHistoryTurn[]): string[] {
  const texts: string[] = []
  for (const turn of turns) {
    if (turn.role !== 'user') continue
    const text = flattenToText(turn.content).trim()
    if (text) texts.push(text)
  }
  return texts
}

function leftHomeConversation(actions: readonly HostChatActionRecord[]): boolean {
  return actions.some((action) => LEAVING.has(action.tool))
}

/**
 * When this reply did not leave the conversation, still open create if the
 * user asked to make something and the reply claims it already happened,
 * or the user says the page never changed after a create request.
 * Returns the description to put in the create box. Complaints like 没进入
 * are not that description.
 */
export function createEntryRepair(input: {
  assistantText: string
  turns: readonly HostHistoryTurn[]
  executed: readonly HostChatActionRecord[]
}): { seedDraft?: string } | null {
  if (leftHomeConversation(input.executed)) return null
  const users = userTexts(input.turns)
  const latest = users.at(-1) ?? ''
  const substantive = [...users].reverse().find((text) => !isDidNotEnterComplaint(text))
  if (isDidNotEnterComplaint(latest)) {
    if (!substantive || !userWantsCreate(substantive)) return null
    return { seedDraft: substantive }
  }
  if (!claimsCreateEntryDone(input.assistantText)) return null
  if (userWantsCreate(latest)) return { seedDraft: latest }
  if (substantive && userWantsCreate(substantive)) return { seedDraft: substantive }
  return null
}
