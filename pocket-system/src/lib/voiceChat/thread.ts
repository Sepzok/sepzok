/**
 * 首页对话的「一条连续对话」：后台是多段（当前段 + 已归档的段），界面按时间连成一条。
 * 纯函数，不读写存储；存储见 store.ts。
 */
import type { ChatMessage } from '../../types.ts'
import type { PendingSegmentSeed } from '../chatTimeline/types.ts'
import { t } from '../i18n/runtime.ts'

/** 归档的一段：`startedAt` 是这段第一条消息的时间。 */
export type VoiceChatArchivedSegment = {
  startedAt: number
  messages: ChatMessage[]
}

/** 开新对话时带过去的要点：只留最近一问一答，不是逐句记录。 */
export type VoiceChatCarryOver = {
  lastUser: string
  lastAssistant: string
}

export type VoiceChatThreadDividerKind = 'newBelow' | 'timeOnly'

export type VoiceChatThreadItem =
  | { type: 'divider'; key: string; at: number; labelKind: VoiceChatThreadDividerKind }
  | { type: 'message'; key: string; message: ChatMessage }
  | { type: 'handoff'; key: string; message: ChatMessage }

/** 时间线一次最多展示几段（含当前段）。 */
export const VOICE_CHAT_LOADED_SEGMENT_CAP = 3

const CARRY_USER_MAX = 200
const CARRY_ASSISTANT_MAX = 300

function clip(text: string, max: number): string {
  const one = text.replace(/\s+/g, ' ').trim()
  if (one.length <= max) return one
  return `${one.slice(0, max - 1)}…`
}

/** 进入对话正文的消息：普通的用户话与回复（带图的用户话、助手询问也算）。 */
export function isThreadChatMessage(message: ChatMessage): boolean {
  if (message.role !== 'user' && message.role !== 'assistant') return false
  if (message.kind && message.kind !== 'chat' && message.kind !== 'ask') return false
  return Boolean(message.content.trim() || message.attachments?.length)
}

/** 第一条进入对话正文的消息时间；交接行不算，避免段的起点落在「已开始创作」上。 */
export function firstThreadMessageAt(messages: readonly ChatMessage[]): number | null {
  for (const row of messages) {
    if (!isThreadChatMessage(row)) continue
    if (typeof row.createdAt === 'number' && row.createdAt > 0) return row.createdAt
  }
  return null
}

/** 从刚结束的一段里取要点：最后一问、最后一答。没有文字则返回 null。 */
export function carryOverFromMessages(
  messages: readonly ChatMessage[],
): VoiceChatCarryOver | null {
  let lastUser = ''
  let lastAssistant = ''
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const row = messages[i]
    if (!row || !isThreadChatMessage(row)) continue
    const text = row.content.trim()
    if (!text) continue
    if (!lastUser && row.role === 'user') lastUser = text
    if (!lastAssistant && row.role === 'assistant') lastAssistant = text
    if (lastUser && lastAssistant) break
  }
  if (!lastUser && !lastAssistant) return null
  return {
    lastUser: clip(lastUser, CARRY_USER_MAX),
    lastAssistant: clip(lastAssistant, CARRY_ASSISTANT_MAX),
  }
}

/** 系统提示里的「此前要点」段；没有要点时返回空串。 */
export function carryOverPromptText(carry: VoiceChatCarryOver | null): string {
  if (!carry) return ''
  const lines = [t('voiceChat.carryOver.intro')]
  if (carry.lastUser) lines.push(t('voiceChat.carryOver.user', { text: carry.lastUser }))
  if (carry.lastAssistant) {
    lines.push(t('voiceChat.carryOver.assistant', { text: carry.lastAssistant }))
  }
  return lines.join('\n')
}

/** 创作开始时交给第一轮的续接种子：与创作段切分用的是同一种形状。 */
export function pendingSeedFromCarryOver(
  carry: VoiceChatCarryOver | null,
): PendingSegmentSeed | null {
  if (!carry) return null
  return {
    lastUser: carry.lastUser,
    lastAssistant: carry.lastAssistant,
    taskBrief: null,
  }
}

/**
 * 按时间排成一条：归档段在前；段与段之间 Older→Older 只标时间，
 * 只有「上一段归档 → 当前段」用「以下是新对话」。
 */
export function buildVoiceChatThreadItems(input: {
  archive: readonly VoiceChatArchivedSegment[]
  current: readonly ChatMessage[]
  now: number
}): VoiceChatThreadItem[] {
  const items: VoiceChatThreadItem[] = []
  const pushMessages = (messages: readonly ChatMessage[]) => {
    for (const message of messages) {
      if (message.kind === 'handoff') {
        items.push({ type: 'handoff', key: message.id, message })
      } else if (isThreadChatMessage(message)) {
        items.push({ type: 'message', key: message.id, message })
      }
    }
  }
  input.archive.forEach((segment, index) => {
    if (index > 0) {
      items.push({
        type: 'divider',
        key: `segment:${segment.startedAt}`,
        at: segment.startedAt,
        labelKind: 'timeOnly',
      })
    }
    pushMessages(segment.messages)
  })
  if (input.archive.length > 0) {
    const at = firstThreadMessageAt(input.current) ?? input.now
    items.push({
      type: 'divider',
      key: `segment:${at}`,
      at,
      labelKind: 'newBelow',
    })
  }
  pushMessages(input.current)
  return items
}

/** 懒加载归档段时：在 cap 内截断 archive 上界，避免一次渲染全部归档。 */
export function visibleArchiveEndIndex(
  archiveLength: number,
  archiveFrom: number,
  cap = VOICE_CHAT_LOADED_SEGMENT_CAP,
): number {
  let to = archiveLength
  while (to - archiveFrom + 1 > cap && to > archiveFrom) {
    to -= 1
  }
  return to
}

export function initialVoiceChatArchiveFrom(
  archiveLength: number,
  cap = VOICE_CHAT_LOADED_SEGMENT_CAP,
): number {
  return Math.max(0, archiveLength - (cap - 1))
}

export type TrailingVoiceChatNextStepsSource = {
  messageId: string
  replyText: string
  steps: string[]
}

/**
 * 当前段最后一条正文消息的建议（含来源消息 id 与回复正文，供「换一批」使用）。
 * 跳过「已开始创作」等非正文行，避免交接留痕把最后一条助手回复的建议顶掉。
 */
export function trailingVoiceChatNextStepsSource(
  messages: readonly ChatMessage[],
): TrailingVoiceChatNextStepsSource | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const row = messages[i]
    if (!row || !isThreadChatMessage(row)) continue
    if (row.kind === 'ask') return null
    if (row.role !== 'assistant' || !row.nextSteps?.length) return null
    return {
      messageId: row.id,
      replyText: row.content ?? '',
      steps: row.nextSteps,
    }
  }
  return null
}

/**
 * 当前段最后一条正文消息的建议：跳过「已开始创作」等非正文行，
 * 避免交接留痕把最后一条助手回复的建议顶掉。
 */
export function trailingVoiceChatNextSteps(
  messages: readonly ChatMessage[],
): string[] {
  return trailingVoiceChatNextStepsSource(messages)?.steps ?? []
}

/** 当前段最后一条正文消息是等待用户选择的询问时，返回它的 id；用户回复后失效。 */
export function trailingVoiceChatLiveAskId(
  messages: readonly ChatMessage[],
): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const row = messages[i]
    if (!row || !isThreadChatMessage(row)) continue
    return row.role === 'assistant' && row.kind === 'ask' && row.askOptions?.length
      ? row.id
      : null
  }
  return null
}

/** 首页对话里的消息在时间区间内（含端点），按时间升序。 */
export function threadMessagesInRange(
  segments: readonly VoiceChatArchivedSegment[],
  current: readonly ChatMessage[],
  fromAt: number,
  toAt: number,
): ChatMessage[] {
  const out: ChatMessage[] = []
  for (const message of [...segments.flatMap((s) => s.messages), ...current]) {
    if (message.createdAt < fromAt || message.createdAt > toAt) continue
    if (!isThreadChatMessage(message)) continue
    out.push(message)
  }
  return out.sort((a, b) => a.createdAt - b.createdAt)
}
