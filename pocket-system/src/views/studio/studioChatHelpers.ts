import { newId } from '../../lib/id'
import { bubbleClassName as sharedBubbleClassName } from '../../lib/chat/bubbleClassName'
import {
  formatBubbleClock as sharedFormatBubbleClock,
  formatMsgTime as sharedFormatMsgTime,
  messageLabel as sharedMessageLabel,
} from '../../lib/chat/bubbleMeta'
import { MESSAGE_BODY_PREVIEW_MAX } from '../../lib/chat/messageBodyFold'
import type { ChatMessage, ChatMessageKind } from '../../types'

export const CHAT_PREVIEW_MAX = MESSAGE_BODY_PREVIEW_MAX
export const THINKING_PREVIEW_MAX = 120

export interface MessageDetail {
  title: string
  content: string
}

export function truncateForPreview(
  content: string,
  max = CHAT_PREVIEW_MAX,
): {
  preview: string
  truncated: boolean
} {
  if (content.length <= max) {
    return { preview: content, truncated: false }
  }
  return { preview: `${content.slice(0, max).trimEnd()}…`, truncated: true }
}

export function processMessageLineCount(content: string): number {
  return String(content || '').split('\n').length
}

/** Process-modal fold: too many chars or too many lines. Create IM only. */
export function processMessageFold(
  content: string,
  kind?: ChatMessageKind,
): {
  needsFold: boolean
  clampClass: 'bubble-body-clamp-2' | 'bubble-body-clamp-4'
} {
  if (kind === 'plan') {
    return { needsFold: false, clampClass: 'bubble-body-clamp-4' }
  }
  const thinking = kind === 'thinking'
  const maxChars = thinking ? THINKING_PREVIEW_MAX : CHAT_PREVIEW_MAX
  const maxLines = thinking ? 2 : 4
  return {
    needsFold:
      content.length > maxChars || processMessageLineCount(content) > maxLines,
    clampClass: thinking ? 'bubble-body-clamp-2' : 'bubble-body-clamp-4',
  }
}

export const formatMsgTime = sharedFormatMsgTime
export const formatBubbleClock = sharedFormatBubbleClock
export const messageLabel = sharedMessageLabel
export const bubbleClassName = sharedBubbleClassName

/** True when this question is already an ask bubble (avoid stacking a duplicate). */
export function transcriptHasAsk(
  messages: Pick<ChatMessage, 'role' | 'kind' | 'content'>[],
  question: string,
): boolean {
  const q = question.trim()
  if (!q) return false
  return messages.some(
    (m) =>
      m.role === 'assistant' &&
      m.kind === 'ask' &&
      m.content.trim() === q,
  )
}

export function newMsg(
  role: ChatMessage['role'],
  content: string,
  extra?: Pick<
    ChatMessage,
    | 'kind'
    | 'usage'
    | 'detail'
    | 'attachments'
    | 'askOptions'
    | 'askPurpose'
    | 'actions'
    | 'promptPurpose'
    | 'actionTaken'
    | 'nextSteps'
  >,
): ChatMessage {
  const kind =
    extra?.kind ??
    (role === 'user' || role === 'assistant' ? ('chat' as const) : undefined)
  const detail = extra?.detail?.trim()
  const attachments = extra?.attachments?.length
    ? extra.attachments
    : undefined
  const askOptions = extra?.askOptions?.length ? extra.askOptions : undefined
  return {
    id: newId('msg'),
    role,
    content,
    createdAt: Date.now(),
    ...(kind ? { kind } : {}),
    ...(extra?.usage ? { usage: extra.usage } : {}),
    ...(detail ? { detail } : {}),
    ...(attachments ? { attachments } : {}),
    ...(askOptions ? { askOptions } : {}),
    ...(extra?.askPurpose ? { askPurpose: extra.askPurpose } : {}),
    ...(extra?.actions?.length ? { actions: extra.actions } : {}),
    ...(extra?.promptPurpose ? { promptPurpose: extra.promptPurpose } : {}),
    ...(extra?.actionTaken ? { actionTaken: extra.actionTaken } : {}),
  }
}
