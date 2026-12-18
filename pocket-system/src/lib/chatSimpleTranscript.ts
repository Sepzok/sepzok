import type { ChatMessage } from '../types.ts'
import { isOffLocaleUserSpeak } from './chat/userSpeakDisplay.ts'
import { isSupersededErrorHint } from './studio/imTranscriptHints.ts'

/**
 * Messages shown in the simplified Studio HUD transcript
 * (user messages + assistant prose results only).
 */
export function isSimpleTranscriptMessage(
  m: ChatMessage,
  ctx?: { messages?: readonly ChatMessage[]; index?: number },
): boolean {
  const kind = m.kind || 'chat'
  if (
    kind === 'thinking' ||
    kind === 'tool' ||
    kind === 'status' ||
    kind === 'usage'
  ) {
    return false
  }
  if (
    kind === 'hint' &&
    ctx?.messages &&
    ctx.index != null &&
    isSupersededErrorHint(ctx.messages, ctx.index)
  ) {
    return false
  }
  if (kind === 'assistant' && isOffLocaleUserSpeak(m.content || '')) {
    return false
  }
  return (
    kind === 'chat' ||
    kind === 'assistant' ||
    kind === 'ask' ||
    kind === 'choice' ||
    kind === 'category' ||
    kind === 'prefs' ||
    kind === 'idea' ||
    kind === 'brief' ||
    kind === 'plan' ||
    kind === 'prompt' ||
    kind === 'hint'
  )
}

export function filterSimpleTranscript(
  messages: ChatMessage[],
): ChatMessage[] {
  return messages.filter((m, index) =>
    isSimpleTranscriptMessage(m, { messages, index }),
  )
}

/** Pause between ticker line steps. Reduced-motion skips the steps. */
export const BUBBLE_TICKER_LINE_MS = 400

/**
 * Ticker / dialog body: keep line breaks, collapse other whitespace.
 * The bubble ticker scrolls by visual line, not one message per step.
 */
export function simpleTranscriptLine(content: string): string {
  return content
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Advance one line toward the latest content; never past the bottom. */
export function nextTickerScrollTop(
  scrollTop: number,
  maxScrollTop: number,
  lineHeight: number,
): number {
  const max = Math.max(0, maxScrollTop)
  if (scrollTop >= max) return max
  const step = lineHeight > 0 ? lineHeight : 1
  return Math.min(max, scrollTop + step)
}
