import { lastNonEmptyLine } from '../../lib/studio/imRows.ts'
import { isIdeaCardPlaceholder } from '../../lib/studio/createImTurns.ts'
import { isOffLocaleUserSpeak } from '../../lib/chat/userSpeakDisplay.ts'
import type { ChatMessage } from '../../types.ts'

export const LIVE_THINKING_MSG_ID = 'studio-llm-live-thinking'

export const LIVE_LINE_MARQUEE_PX_PER_SEC = 40
export const LIVE_LINE_MARQUEE_MIN_SEC = 6
export const LIVE_LINE_ROLL_MS = 280
/** Wait copy only after this long with no new last-line / streamed-text update. */
export const LIVE_WAIT_STALL_MS = 3000
/** Rotate filler tips while the one-line bar has no real activity. */
export const LIVE_WAIT_TIP_MS = 8000

export const PROCESS_WAIT_TIP_KEYS = [
  'studio.hud.wait.tip.iterate',
  'studio.hud.wait.tip.iterateOk',
  'studio.hud.wait.tip.iterateCloser',
  'studio.hud.wait.tip.iterateDraft',
  'studio.hud.wait.tip.iterateRest',
  'studio.hud.wait.tip.wait',
  'studio.hud.wait.tip.complex',
  'studio.hud.wait.tip.plan',
  'studio.hud.wait.tip.preview',
  'studio.hud.wait.tip.scope',
  'studio.hud.wait.tip.specific',
  'studio.hud.wait.tip.next',
] as const

function isWaitLiveCopy(liveLine: string, waitText: string): boolean {
  const live = liveLine.trim()
  const wait = waitText.trim()
  return Boolean(wait) && live === wait
}

/** Empty, HUD wait copy, or the idea-placeholder sentence — not real activity. */
export function isGenericProcessWaitLine(
  text: string,
  waitText: string,
): boolean {
  const line = lastNonEmptyLine(text)
  if (!line) return true
  if (isWaitLiveCopy(line, waitText)) return true
  return isIdeaCardPlaceholder(line)
}

export function processRunningLeadVisible(
  liveText: string,
  waitText: string,
): boolean {
  return !isGenericProcessWaitLine(liveText, waitText)
}

export function processWaitFillerActive(
  liveText: string,
  waitText: string,
): boolean {
  return isGenericProcessWaitLine(liveText, waitText)
}

/** Fill empty / wait-only bars with a tip. Real activity is unchanged. */
export function processDisplayedLiveText(
  liveText: string,
  waitText: string,
  tip: string,
): string {
  if (!processWaitFillerActive(liveText, waitText)) return liveText
  const fill = tip.trim()
  return fill || waitText
}

export function processWaitLeadLabel(
  liveText: string,
  waitText: string,
  statusLabel: string,
): string {
  if (processWaitFillerActive(liveText, waitText)) return waitText
  return statusLabel
}

/** Wait filler is one rotating line — no second title beside it. */
export function processWaitLeadVisible(
  liveText: string,
  waitText: string,
  allowLead: boolean,
): boolean {
  if (processWaitFillerActive(liveText, waitText)) return false
  return allowLead && processRunningLeadVisible(liveText, waitText)
}

/**
 * In-flight assistant text wins over the last committed line.
 * Streamed reasoning stays in the process modal, not this one-line bar.
 */
export function processRunningLiveText(
  lastLine: string,
  liveLine?: string,
  liveKind?: string,
  waitText = '',
): string {
  if (liveKind === 'thinking') return lastNonEmptyLine(lastLine)
  const live = String(liveLine || '')
  if (isOffLocaleUserSpeak(live)) return lastNonEmptyLine(lastLine)
  if (!liveKind && isWaitLiveCopy(live, waitText)) {
    return lastNonEmptyLine(lastLine)
  }
  return lastNonEmptyLine(live) || lastNonEmptyLine(lastLine)
}

/** Key that resets the wait-copy stall timer. Wait copy itself is not activity. */
export function processLiveActivityKey(
  lastLine: string,
  liveLine?: string,
  liveKind?: string,
  waitText = '',
): string {
  const live = String(liveLine || '').trim()
  const ignoreLive =
    liveKind === 'thinking' ||
    (!liveKind && isWaitLiveCopy(live, waitText))
  return `${lastNonEmptyLine(lastLine)}\n${ignoreLive ? '' : live}`
}

/** Last real progress until stall; then the wait copy. */
export function processStalledRunningLiveText(input: {
  lastLine: string
  liveLine?: string
  liveKind?: string
  waitText: string
  stalled: boolean
}): string {
  const base = processRunningLiveText(
    input.lastLine,
    input.liveLine,
    input.liveKind,
    input.waitText,
  )
  if (input.stalled) return input.waitText
  return base
}

/** Streamed reasoning only — wait copy and tool arguments stay out. */
export function processLiveThinkingMessage(
  liveKind?: string,
  liveLine?: string,
): ChatMessage | null {
  if (liveKind !== 'thinking') return null
  const content = String(liveLine || '').trim()
  if (!content) return null
  return {
    id: LIVE_THINKING_MSG_ID,
    role: 'assistant',
    kind: 'thinking',
    content,
    createdAt: 0,
  }
}

/** New sentence vs the same line still streaming. Empty → first line is not a roll. */
export function isLiveLineReplace(prev: string, next: string): boolean {
  if (prev === next) return false
  if (!prev || !next) return false
  return !next.startsWith(prev)
}

export function liveLineNeedsMarquee(
  scrollWidth: number,
  clientWidth: number,
  wasOverflow = false,
): boolean {
  if (wasOverflow) return scrollWidth > clientWidth
  return scrollWidth > clientWidth + 1
}

export function liveLineMarqueeDurationSec(
  scrollWidth: number,
  pxPerSec = LIVE_LINE_MARQUEE_PX_PER_SEC,
): number {
  const speed = pxPerSec > 0 ? pxPerSec : LIVE_LINE_MARQUEE_PX_PER_SEC
  return Math.max(LIVE_LINE_MARQUEE_MIN_SEC, scrollWidth / speed)
}
