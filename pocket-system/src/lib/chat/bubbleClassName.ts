import { toolBubbleTone } from '../agent/toolNarrative'
import type { ChatMessage, ChatMessageKind } from '../../types'

/** Shared bubble chrome classes for every conversation surface. */
export function bubbleClassName(m: ChatMessage): string {
  if (m.kind === 'choice') return 'bubble bubble-user bubble-choice'
  if (m.role === 'user') return 'bubble bubble-user'
  const kind: ChatMessageKind = m.kind || 'chat'
  if (kind === 'chat') return 'bubble bubble-assistant'
  if (kind === 'assistant') {
    return 'bubble bubble-assistant bubble-tool bubble-tool-text'
  }
  if (kind === 'thinking') return 'bubble bubble-assistant bubble-thinking'
  if (kind === 'status') return 'bubble bubble-assistant bubble-status'
  if (kind === 'usage') return 'bubble bubble-assistant bubble-usage'
  if (kind === 'ask') return 'bubble bubble-assistant bubble-ask'
  if (kind === 'prompt') return 'bubble bubble-assistant bubble-prompt'
  if (kind === 'hint') return 'bubble bubble-assistant bubble-hint'
  if (kind === 'category') return 'bubble bubble-assistant bubble-category'
  if (kind === 'prefs') return 'bubble bubble-assistant bubble-prefs'
  if (kind === 'idea') return 'bubble bubble-assistant bubble-idea'
  if (kind === 'brief') return 'bubble bubble-assistant bubble-brief'
  if (kind === 'plan') return 'bubble bubble-status bubble-plan'
  if (kind === 'tool') {
    return `bubble bubble-assistant bubble-tool bubble-tool-${toolBubbleTone(m.content)}`
  }
  return 'bubble bubble-assistant'
}
