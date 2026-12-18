import { newId } from '../id.ts'
import type {
  ChatChoiceChip,
  ChatChoiceMode,
  ChatChoiceSource,
  ChatMessage,
  ChatMessageKind,
} from '../../types.ts'

export function turn(
  role: ChatMessage['role'],
  content: string,
  kind: ChatMessageKind,
  detail?: string,
): ChatMessage {
  return {
    id: newId('msg'),
    role,
    content,
    createdAt: Date.now(),
    kind,
    ...(detail ? { detail } : {}),
  }
}

export const CREATE_IM_RESULT_KINDS = [
  'category',
  'prefs',
  'idea',
  'brief',
] as const

export type CreateImResultKind = (typeof CREATE_IM_RESULT_KINDS)[number]

export function createImOpUser(
  kind: CreateImResultKind,
  content: string,
): ChatMessage {
  return turn('user', content, kind)
}

export function formatPrefsSnapshotChips(
  chips: readonly ChatChoiceChip[],
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  return chips
    .map((row) => formatPrefsDeltaLine(row, locale))
    .filter(Boolean)
    .join(' ')
}

export function formatPrefsDeltaLine(
  chip: Pick<ChatChoiceChip, 'label' | 'dimLabel'>,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const value = chip.label.trim()
  const dim = chip.dimLabel?.trim() ?? ''
  if (!dim) return value
  return locale === 'en' ? `${dim}: ${value}` : `${dim}：${value}`
}

export function formatPrefsSnapshotForLlm(
  chips: readonly ChatChoiceChip[],
): string {
  const lines = chips
    .map((row) => {
      const value = row.label.trim()
      if (!value) return ''
      const dim = row.dimLabel?.trim() ?? ''
      return dim ? `- ${dim}：${value}` : `- ${value}`
    })
    .filter(Boolean)
  return lines.join('\n')
}

export function createChoiceMessage(input: {
  content: string
  source: ChatChoiceSource
  mode?: ChatChoiceMode
  snapshot?: readonly ChatChoiceChip[]
}): ChatMessage {
  const snapshot = input.snapshot?.length
    ? input.snapshot.map((row) => ({ ...row }))
    : undefined
  return {
    id: newId('msg'),
    role: 'user',
    content: input.content.trim(),
    createdAt: Date.now(),
    kind: 'choice',
    choiceSource: input.source,
    ...(input.mode ? { choiceMode: input.mode } : {}),
    ...(snapshot ? { choiceSnapshot: snapshot } : {}),
  }
}

const VISIBLE_TRANSCRIPT_KINDS = new Set<ChatMessageKind>([
  'chat',
  'choice',
  'idea',
  'brief',
  'ask',
  'category',
  'prefs',
  'prompt',
  'plan',
])

export function lastVisibleTranscriptMessage(
  messages: readonly Pick<
    ChatMessage,
    | 'role'
    | 'kind'
    | 'content'
    | 'id'
    | 'createdAt'
    | 'choiceSource'
    | 'choiceSnapshot'
    | 'choiceMode'
  >[],
): (typeof messages)[number] | undefined {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const row = messages[i]
    const kind = row.kind || 'chat'
    if (
      kind === 'thinking' ||
      kind === 'tool' ||
      kind === 'status' ||
      kind === 'usage' ||
      kind === 'hint'
    ) {
      continue
    }
    if (row.role !== 'user' && row.role !== 'assistant') continue
    if (VISIBLE_TRANSCRIPT_KINDS.has(kind) || !row.kind) return row
  }
  return undefined
}

export function createImResult(
  kind: CreateImResultKind,
  content: string,
  extra?: Pick<ChatMessage, 'detail'>,
): ChatMessage {
  return turn('assistant', content, kind, extra?.detail)
}

export function createImHint(
  content: string,
  extra?: Pick<ChatMessage, 'detail'>,
): ChatMessage {
  const soft = content.trim()
  const detail = extra?.detail?.trim()
  return turn(
    'assistant',
    soft,
    'hint',
    detail && detail !== soft ? detail : undefined,
  )
}

export function shouldAppendCreateHint(
  messages: readonly Pick<ChatMessage, 'kind' | 'content'>[],
  content: string,
): boolean {
  const next = content.trim()
  if (!next) return false
  return !messages.some((row) => row.content.trim() === next)
}

export function ideaOpinionContent(draft: string, emptyLabel: string): string {
  return draft.trim() || emptyLabel
}

export function isCreateImActionTarget(
  msg: Pick<ChatMessage, 'role' | 'kind'> | null | undefined,
  kind: CreateImResultKind,
): boolean {
  return Boolean(msg && msg.role === 'assistant' && msg.kind === kind)
}

export function hasUserChatTurns(
  messages: readonly Pick<ChatMessage, 'role' | 'kind'>[],
): boolean {
  return messages.some(
    (m) => m.role === 'user' && (!m.kind || m.kind === 'chat'),
  )
}

/** User-originated create discussion — not assistant seed / hints. */
export function hasCreateConversationProgress(
  messages: readonly Pick<ChatMessage, 'role' | 'kind'>[],
): boolean {
  return messages.some((m) => {
    if (m.role !== 'user') return false
    if (!m.kind || m.kind === 'chat' || m.kind === 'choice') return true
    return (CREATE_IM_RESULT_KINDS as readonly string[]).includes(m.kind)
  })
}

export function readForegroundComposerText(): string {
  if (typeof document === 'undefined') return ''
  const field = document.querySelector(
    '.studio-session-host[data-park-mode="foreground"] .studio-create-sheet-foot textarea',
  )
  return field instanceof HTMLTextAreaElement ? field.value.trim() : ''
}
