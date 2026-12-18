import type { ChatMessage, ChatMessageKind } from '../../types.ts'

const LATER_USER_FACING = new Set<ChatMessageKind>([
  'chat',
  'assistant',
  'ask',
  'choice',
  'category',
  'prefs',
  'idea',
  'brief',
  'prompt',
])

export function hintErrorDetail(
  message: Pick<ChatMessage, 'kind'> &
    Partial<Pick<ChatMessage, 'content' | 'detail'>>,
): string | undefined {
  if (message.kind !== 'hint' && message.kind !== 'status') return undefined
  const soft = (message.content || '').trim()
  const detail = message.detail?.trim()
  if (!detail || detail === soft) return undefined
  return detail
}

const AUTOFIX_USER_PROMPT_PREFIXES = [
  '预览运行出错，请用 edit_file / write_file 修复',
  '请根据以下错误修复应用（优先 edit_file）',
]

/**
 * Error detail for transcript bubbles (both assistant/system fail hints and
 * auto-detected / manual runtime-error prompts sent as user messages).
 * Kept separate from `hintErrorDetail` so `isSupersededErrorHint` never hides
 * user messages from the transcript.
 */
export function messageErrorDetail(
  message: Pick<ChatMessage, 'kind'> &
    Partial<Pick<ChatMessage, 'role' | 'content' | 'detail'>>,
): string | undefined {
  const fromHint = hintErrorDetail(message)
  if (fromHint) return fromHint
  if (message.role !== 'user') return undefined
  const explicit = message.detail?.trim()
  if (explicit) return explicit
  const content = (message.content || '').trim()
  if (!content) return undefined
  if (!AUTOFIX_USER_PROMPT_PREFIXES.some((p) => content.startsWith(p))) {
    return undefined
  }
  const marker = '\n\n错误：\n'
  const idx = content.indexOf(marker)
  if (idx >= 0) {
    const extracted = content.slice(idx + marker.length).trim()
    if (extracted) return extracted
  }
  const nl = content.indexOf('\n')
  if (nl >= 0) {
    const extracted = content.slice(nl + 1).trim()
    if (extracted) return extracted
  }
  return content
}

/** Fail hint later replaced by prose / ask / a card — hide from the main transcript. */
export function isSupersededErrorHint(
  messages: readonly Pick<ChatMessage, 'kind' | 'content' | 'detail'>[],
  index: number,
): boolean {
  const row = messages[index]
  if (!row || !hintErrorDetail(row)) return false
  for (let i = index + 1; i < messages.length; i += 1) {
    const later = messages[i]
    const kind = later.kind || 'chat'
    if (LATER_USER_FACING.has(kind)) return true
    if (kind === 'hint' && !hintErrorDetail(later)) return true
  }
  return false
}