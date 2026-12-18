import type { ChatMessage } from '../../types'
import { isEnglishAgentLocale } from './agentLocale.ts'
import {
  appendIdeaDiscussHint,
  buildIdeaDiscussHint,
  isIdeaDiscussActive,
  latestCompletedIdea,
} from '../studio/ideaDiscuss.ts'
import { formatPrefsSnapshotForLlm } from '../studio/createImMessages.ts'
import { isIdeaHistorySkipLabel } from '../studio/createImIdeaHistory.ts'
import {
  buildUserContentWithImages,
  flattenToText,
  type MessageContent,
} from '../llm/messageContent.ts'
import {
  buildCompactCheckpointContent,
  SUMMARY_CHAR_CAP,
} from './compactCheckpoint.ts'
import {
  collectEarlierUserTaskPrompts,
  findLastUserTaskPrompt,
  lastUsefulAssistantText,
} from './continueResume.ts'

export type HistoryLlmMessage = {
  role: 'user' | 'assistant'
  content: MessageContent
}

export const EARLIER_USER_HEADING =
  '【更早的用户要求，若与后面冲突，以最新一条为准】'

function isChatMessage(m: ChatMessage): boolean {
  return (
    (m.role === 'user' || m.role === 'assistant') &&
    (!m.kind || m.kind === 'chat')
  )
}

function isChromeChoiceContent(text: string): boolean {
  return isIdeaHistorySkipLabel(text)
}

function isPrefsSticky(m: ChatMessage): boolean {
  if (m.role !== 'user' || isChromeChoiceContent(m.content || '')) return false
  if (
    m.kind === 'choice' &&
    (m.choiceSource === 'prefs' || m.choiceSource === 'scope')
  ) {
    return true
  }
  return m.kind === 'prefs'
}

function isStickyLlmMessage(m: ChatMessage): boolean {
  if (m.role === 'assistant' && m.kind === 'ask') return true
  if (m.role !== 'user' || isChromeChoiceContent(m.content || '')) return false
  if (m.kind === 'choice') return true
  return (
    m.kind === 'prefs' ||
    m.kind === 'category' ||
    m.kind === 'idea' ||
    m.kind === 'brief'
  )
}

function stickyLlmContent(m: ChatMessage): string {
  if (isPrefsSticky(m) && m.choiceSnapshot?.length) {
    return formatPrefsSnapshotForLlm(m.choiceSnapshot)
  }
  return flattenToText(m.content)
}

function messageToLlmContent(m: ChatMessage): MessageContent {
  const urls =
    m.role === 'user' && m.attachments?.length
      ? m.attachments.map((a) => a.dataUrl).filter(Boolean)
      : []
  if (urls.length) {
    return buildUserContentWithImages(m.content || '', urls)
  }
  return m.content
}

function clipUserLine(text: string, max = 2_000): string {
  const one = text.replace(/\s+/g, ' ').trim()
  if (!one) return ''
  return one.length > max ? `${one.slice(0, max)}…` : one
}

export function buildEarlierUserNote(droppedUsers: string[]): string {
  const seen = new Set<string>()
  const lines: string[] = []
  for (const raw of droppedUsers) {
    const line = clipUserLine(raw)
    if (!line || seen.has(line)) continue
    seen.add(line)
    lines.push(line)
    if (lines.length >= 8) break
  }
  if (!lines.length) return ''
  return `${EARLIER_USER_HEADING}\n${lines.map((l) => `- ${l}`).join('\n')}`
}

export const FOLLOW_UP_HISTORY_SEED_ID = 'follow-up-context-seed'
/** Keep file index + goal + brief; wider than in-loop fold so a new session can judge context. */
export const FOLLOW_UP_SEED_CHAR_CAP = 8_000

export type HistoryToLlmOptions = {
  recentLimit?: number
  files?: Record<string, string>
  /** Set when the caller already knows the app is an empty starter. */
  starterEmpty?: boolean
  entry?: string
  taskBrief?: string | null
  /** Soft cap for the dropped-prefix summary. Page packs pass a smaller budget. */
  cap?: number
}

/** Keep file index + goals; shrink when the pack budget is tight (page / MiniCPM). */
export function historyWindowSummaryCap(budget?: number): number {
  if (budget == null || !Number.isFinite(budget) || budget <= 0) {
    return Math.min(FOLLOW_UP_SEED_CHAR_CAP, SUMMARY_CHAR_CAP)
  }
  return Math.min(
    FOLLOW_UP_SEED_CHAR_CAP,
    Math.max(400, Math.floor(budget * 0.35)),
  )
}

function droppedWindowSummary(
  dropped: ChatMessage[],
  options?: HistoryToLlmOptions,
): string {
  const rows = dropped.map((m) => ({
    role: m.role,
    content: flattenToText(m.content) || '',
    kind: m.kind,
    choiceSource: m.choiceSource,
    detail: m.detail,
  }))
  const lastUser = findLastUserTaskPrompt(rows)
  const last = lastUsefulAssistantText(rows)
  const brief = (options?.taskBrief || '').trim()
  const files = options?.files
  const hasFiles = Boolean(files && Object.keys(files).length)
  if (!lastUser && !last && !brief && !hasFiles) {
    return buildEarlierUserNote(
      dropped
        .filter((m) => m.role === 'user')
        .map((m) => flattenToText(m.content)),
    )
  }
  return buildCompactCheckpointContent(
    {
      currentPrompt: lastUser,
      earlierUsers: collectEarlierUserTaskPrompts(rows, lastUser, 200),
      taskBrief: brief || null,
      lastAssistant: last,
      files,
      entry: options?.entry,
    },
    {
      prompt: 800,
      earlier: 200,
      brief: 400,
      last: 200,
      log: 0,
      files: true,
      cap: options?.cap ?? historyWindowSummaryCap(),
    },
  )
}

/**
 * 回喂 chat、choice（偏好折成一份最新快照）、ask。
 * chat 取最近 recentLimit 条；窗口外折成【对话摘要】。choice / ask 粘性，不进 80 字裁。
 * User attachments → multimodal content parts（最终仍经 prepareMessagesForLlm）。
 */
export function historyToLlm(
  messages: ChatMessage[],
  options?: HistoryToLlmOptions,
): HistoryLlmMessage[] {
  const recentLimit = options?.recentLimit ?? 20
  const indexed = messages.map((m, index) => ({ m, index }))
  const chat = indexed.filter(({ m }) => isChatMessage(m))
  const lastPrefsIndex = [...indexed]
    .reverse()
    .find(({ m }) => isPrefsSticky(m))?.index
  const sticky = indexed.filter(({ m, index }) => {
    if (isPrefsSticky(m)) return index === lastPrefsIndex
    return isStickyLlmMessage(m) && !isPrefsSticky(m)
  })
  if (!chat.length && !sticky.length) return []

  const tailStart = Math.max(0, chat.length - recentLimit)
  const dropped = chat.slice(0, tailStart).map(({ m }) => m)
  const tail = chat.slice(tailStart)
  const earlierNote = dropped.length ? droppedWindowSummary(dropped, options) : ''
  const live = [...sticky, ...tail].sort((a, b) => a.index - b.index)

  const out: HistoryLlmMessage[] = []
  const seen = new Set<string>()
  const push = (role: 'user' | 'assistant', content: MessageContent, key: string) => {
    if (seen.has(key)) return
    seen.add(key)
    out.push({ role, content })
  }

  if (earlierNote) {
    push('user', earlierNote, `earlier:${earlierNote}`)
  }
  for (const { m } of live) {
    if (isChatMessage(m)) {
      const content = messageToLlmContent(m)
      const key = `${m.id}:${m.role}:${typeof content === 'string' ? content : JSON.stringify(content)}`
      push(m.role as 'user' | 'assistant', content, key)
      continue
    }
    const content = stickyLlmContent(m)
    if (!content.trim()) continue
    const role = m.role === 'assistant' ? 'assistant' : 'user'
    push(role, content, `${m.id}:${role}:${content}`)
  }
  if (
    (options?.files || options?.starterEmpty) &&
    isIdeaDiscussActive({
      files: options.files,
      starterEmpty: options.starterEmpty,
      messages,
    })
  ) {
    const idea = latestCompletedIdea(messages)
    if (idea) {
      const locale = isEnglishAgentLocale() ? 'en' : 'zh-CN'
      return appendIdeaDiscussHint(
        out,
        buildIdeaDiscussHint(idea.content, locale),
      )
    }
  }
  return out
}

export type FollowUpHistorySeed = {
  messages: ChatMessage[]
  leaseLastUserPrompt?: string
  taskBrief?: string | null
  lastAssistant?: string
  files?: Record<string, string>
  entry?: string
  /** First create on an empty starter — not the same app starting a new session. */
  emptyStarter?: boolean
}

/**
 * Live chat with a real user task stays as-is.
 * Same app with no live task (new session / cleared transcript) gets a
 * conversation summary. Empty starter with no prior work stays empty.
 * Never persist the seed.
 */
export function seedFollowUpHistory(input: FollowUpHistorySeed): ChatMessage[] {
  const messages = input.messages
  const rows = messages.map((m) => ({
    role: m.role,
    content: m.content || '',
    kind: m.kind,
    choiceSource: m.choiceSource,
    detail: m.detail,
  }))
  if (findLastUserTaskPrompt(rows)) return messages
  const lastUser = input.leaseLastUserPrompt?.trim() || ''
  const brief = (input.taskBrief || '').trim()
  const last =
    (input.lastAssistant || '').trim() || lastUsefulAssistantText(rows)
  const files = input.files
  const hasFiles = Boolean(files && Object.keys(files).length)
  const hasWork =
    Boolean(lastUser || brief || last) ||
    (hasFiles && input.emptyStarter !== true)
  if (!hasWork) return messages
  const content = buildCompactCheckpointContent(
    {
      currentPrompt: lastUser,
      earlierUsers: collectEarlierUserTaskPrompts(rows, lastUser, 200),
      taskBrief: brief || null,
      lastAssistant: last,
      files: input.emptyStarter ? undefined : files,
      entry: input.entry,
    },
    {
      prompt: 800,
      earlier: 200,
      brief: 800,
      last: 400,
      log: 0,
      files: true,
      cap: FOLLOW_UP_SEED_CHAR_CAP,
    },
  )
  return [
    {
      id: FOLLOW_UP_HISTORY_SEED_ID,
      role: 'user',
      content,
      createdAt: 0,
      kind: 'chat',
    },
  ]
}

/** Android native loop only accepts string content. */
export function historyToNativeRows(
  messages: ChatMessage[],
  options?: HistoryToLlmOptions,
): Array<{ role: 'user' | 'assistant'; content: string }> {
  return historyToLlm(messages, options).map((m) => ({
    role: m.role,
    content: flattenToText(m.content),
  }))
}
