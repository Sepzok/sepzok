/**
 * Parked-session speech line — actionable / in-progress states only.
 * Shows ask, continue, busy status or the finished reply; hides when idle.
 */
import type { ChatMessage } from '../../types.ts'
import { isOffLocaleUserSpeak } from '../chat/userSpeakDisplay.ts'

export const BUBBLE_SNOOZE_IDS = [
  'once',
  '15s',
  '1m',
  '5m',
  '15m',
  'session',
] as const

export type BubbleSnoozeId = (typeof BUBBLE_SNOOZE_IDS)[number]

export const BUBBLE_SNOOZE_MS: Record<
  Exclude<BubbleSnoozeId, 'once' | 'session'>,
  number
> = {
  '15s': 15_000,
  '1m': 60_000,
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
}

export const BUBBLE_TEXT_MAX = 140


export function shouldOfferParkedDoneSpeech(input: {
  sessionActive: boolean
  busy: boolean
  awaitingUser: boolean
  pendingContinue: boolean
  stopReason?: string | null
  hasEntryFile?: boolean
}): boolean {
  if (
    input.sessionActive ||
    input.busy ||
    input.awaitingUser ||
    input.pendingContinue
  ) {
    return false
  }
  if (input.stopReason === 'finished') return true
  return (
    (input.stopReason === 'incomplete' || input.stopReason === 'aborted') &&
    input.hasEntryFile === true
  )
}

/** 去使用 only when the finished app can actually be opened. */
export function shouldOfferParkedUseButton(input: {
  offerDoneSpeech: boolean
  isPendingCreate: boolean
  isHomeApp: boolean
  hasEntryFile?: boolean
}): boolean {
  if (!input.offerDoneSpeech || input.isHomeApp) return false
  if (input.isPendingCreate) return input.hasEntryFile === true
  return true
}


export type BubbleKind = 'ask' | 'continue' | 'status' | 'reply'

export type BubbleSpeech = {
  kind: BubbleKind
  text: string
  /** Host-side work notes. Shown separately from the spoken answer. */
  notes?: string
}

export type BubbleSnoozeState =
  | { id: 'none' }
  | { id: 'once'; signature: string }
  | { id: 'until'; at: number }
  | { id: 'session'; token: string }

export function bubbleSessionToken(
  appId: string,
  firstCreatedAt?: number,
): string {
  return `${appId}:${firstCreatedAt ?? 0}`
}

export function bubbleSignature(speech: BubbleSpeech): string {
  if (speech.kind === 'status') return 'status'
  const notes = speech.notes?.slice(0, 40) ?? ''
  return `${speech.kind}:${speech.text.slice(0, 80)}:${notes}`
}

export function applyBubbleSnooze(
  id: BubbleSnoozeId,
  now: number,
  sessionToken: string,
  signature: string,
): BubbleSnoozeState {
  if (id === 'once') return { id: 'once', signature }
  if (id === 'session') return { id: 'session', token: sessionToken }
  return { id: 'until', at: now + BUBBLE_SNOOZE_MS[id] }
}

export function isBubbleSnoozed(
  state: BubbleSnoozeState,
  now: number,
  sessionToken: string,
  signature: string,
): boolean {
  if (state.id === 'none') return false
  if (state.id === 'once') return state.signature === signature
  if (state.id === 'until') return now < state.at
  return state.token === sessionToken
}

/** Lift dismiss-once when idle, or when status was closed and a new kind appears. */
export function shouldLiftOnceSnooze(
  state: BubbleSnoozeState,
  speech: BubbleSpeech | null,
): boolean {
  if (state.id !== 'once') return false
  if (!speech) return true
  return state.signature === 'status' && speech.kind !== 'status'
}

export function clipBubbleText(text: string, max = BUBBLE_TEXT_MAX): string {
  const trimmed = text.trim().replace(/\s+/g, ' ')
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, Math.max(1, max - 1))}…`
}


export function latestAssistantReply(messages: ChatMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (!m || m.role !== 'assistant') continue
    const kind = m.kind || 'chat'
    if (
      kind === 'ask' ||
      kind === 'thinking' ||
      kind === 'tool' ||
      kind === 'status' ||
      kind === 'usage'
    ) {
      continue
    }
    const text = m.content.trim()
    if (!text) continue
    if (kind === 'assistant' && isOffLocaleUserSpeak(text)) continue
    return text
  }
  return null
}

export function resolveParkedSpeech(input: {
  awaitingUser: boolean
  askText?: string | null
  pendingContinue: boolean
  continueText?: string | null
  busy: boolean
  statusText?: string | null
  /** @deprecated Idle replay removed — pass only for tests / legacy callers. */
  replyText?: string | null
  /** Parked + finished: surface the completion reply (foreground idle stays hidden). */
  parkedDone?: boolean
}): BubbleSpeech | null {
  if (input.awaitingUser && input.askText?.trim()) {
    return { kind: 'ask', text: clipBubbleText(input.askText) }
  }
  if (input.pendingContinue && !input.busy && !input.awaitingUser) {
    const text = input.continueText?.trim() || input.statusText?.trim()
    if (text) return { kind: 'continue', text: clipBubbleText(text) }
  }
  if (input.busy && input.statusText?.trim()) {
    return {
      kind: 'status',
      text: clipBubbleText(input.statusText),
    }
  }
  if (input.parkedDone && input.replyText?.trim()) {
    return { kind: 'reply', text: clipBubbleText(input.replyText) }
  }
  return null
}
