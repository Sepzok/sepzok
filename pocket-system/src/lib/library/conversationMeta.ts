import type { AppConversation, ChatMessage, ChatRole } from '../../types.ts'
import {
  filterSimpleTranscript,
  simpleTranscriptLine,
} from '../chatSimpleTranscript.ts'
export const LIST_PREVIEW_MAX_CHARS = 80

const CHAT_TAIL_LINES = 40

export function isAppConversation(raw: unknown): raw is AppConversation {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const rec = raw as AppConversation
  return typeof rec.preview === 'string' && typeof rec.at === 'number' && Number.isFinite(rec.at)
}

export function clipConversationPreview(text: string): string {
  const line = simpleTranscriptLine(text)
  if (line.length <= LIST_PREVIEW_MAX_CHARS) return line
  return `${line.slice(0, LIST_PREVIEW_MAX_CHARS).trimEnd()}…`
}

export function conversationFromMessages(
  messages: readonly ChatMessage[] | undefined,
): AppConversation | undefined {
  if (!messages?.length) return undefined
  const rows = filterSimpleTranscript([...messages])
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i]
    if (!row) continue
    const preview = clipConversationPreview(row.content)
    if (!preview) continue
    const at =
      typeof row.createdAt === 'number' && Number.isFinite(row.createdAt)
        ? row.createdAt
        : 0
    return { preview, at, role: conversationRole(row.role) }
  }
  return undefined
}

function conversationRole(role: ChatRole): 'user' | 'assistant' {
  return role === 'user' ? 'user' : 'assistant'
}

/** One display row from the catalog stub. Not a persisted transcript. */
export function catalogTailMessage(
  conversation: AppConversation | null | undefined,
): ChatMessage | null {
  const preview = conversation?.preview?.trim()
  if (!preview || typeof conversation?.at !== 'number' || !Number.isFinite(conversation.at)) {
    return null
  }
  return {
    id: 'catalog-tail',
    role: conversation.role === 'user' ? 'user' : 'assistant',
    kind: 'chat',
    content: preview,
    createdAt: conversation.at,
  }
}

function parseChatLine(line: string): ChatMessage | null {
  try {
    const raw = JSON.parse(line) as unknown
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const rec = raw as ChatMessage
    if (typeof rec.role !== 'string' || typeof rec.content !== 'string') return null
    return rec
  } catch {
    return null
  }
}

/** Last simple-transcript line in chat.jsonl, without keeping the whole file as messages. */
export function conversationFromChatText(
  text: string | null | undefined,
): AppConversation | undefined {
  const raw = String(text || '')
  if (!raw.trim()) return undefined
  const lines: string[] = []
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue
    lines.push(line)
    if (lines.length > CHAT_TAIL_LINES) lines.shift()
  }
  const parsed: ChatMessage[] = []
  for (const line of lines) {
    const msg = parseChatLine(line)
    if (msg) parsed.push(msg)
  }
  return conversationFromMessages(parsed)
}
