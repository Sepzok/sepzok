/** Idle stretch that starts a new chat segment. Shared by Studio and menu chat. */
export const SESSION_IDLE_GAP_MS = 30 * 60 * 1000

export function lastMessageTime(
  messages: Array<{ createdAt?: number }>,
): number | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const at = messages[i]?.createdAt
    if (typeof at === 'number' && Number.isFinite(at) && at > 0) return at
  }
  return null
}

export function idleGapExceeded(
  lastAt: number | null,
  now: number,
  gapMs = SESSION_IDLE_GAP_MS,
): boolean {
  if (lastAt == null) return false
  return now - lastAt > gapMs
}

/**
 * A new segment starts only when sending, and only when nothing is in flight.
 * Opening a late chat draws a divider and leaves storage alone.
 */
export function shouldStartNewSegment(input: {
  lastMessageAt: number | null
  now: number
  running: boolean
  pendingAsk: boolean
  pendingContinue: boolean
  gapMs?: number
}): boolean {
  if (input.running || input.pendingAsk || input.pendingContinue) return false
  return idleGapExceeded(input.lastMessageAt, input.now, input.gapMs)
}

export function formatSegmentTime(at: number, locale: string): string {
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return ''
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  if (locale.toLowerCase().startsWith('zh')) {
    return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
  }
  const month = d.toLocaleString('en', { month: 'short' })
  return `${month} ${d.getDate()}, ${hm}`
}

/** Slack before treating the reader as still following the live tail. */
export const CHAT_NEAR_BOTTOM_PX = 100

export type ScrollMetrics = {
  scrollTop: number
  clientHeight: number
  scrollHeight: number
}

export function isNearScrollBottom(
  scroller: ScrollMetrics,
  slackPx = CHAT_NEAR_BOTTOM_PX,
): boolean {
  return (
    scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= slackPx
  )
}

/**
 * When the reader is already following the live tail, a shrinking viewport
 * (e.g. suggestion chips appearing above the composer) or growing content
 * (e.g. a handoff card mounting) can push the distance from bottom past the
 * slack without the reader scrolling up. Keep following in that case instead
 * of flipping to "jump to latest".
 */
export function shouldStayFollowingOnScroll(
  prev: ScrollMetrics | null,
  next: ScrollMetrics,
  wasFollowing: boolean,
  slackPx = CHAT_NEAR_BOTTOM_PX,
): boolean {
  if (isNearScrollBottom(next, slackPx)) return true
  if (!wasFollowing || !prev) return false
  if (next.scrollTop < prev.scrollTop) return false
  return (
    next.clientHeight < prev.clientHeight ||
    next.scrollHeight > prev.scrollHeight
  )
}

export function applyChatScroll(
  scroller: {
    scrollHeight: number
    scrollTop: number
    scrollTo?: (opts: { top: number; behavior: ScrollBehavior }) => void
  },
  behavior: ScrollBehavior = 'auto',
): void {
  const top = scroller.scrollHeight
  if (behavior === 'smooth' && typeof scroller.scrollTo === 'function') {
    scroller.scrollTo({ top, behavior: 'smooth' })
    return
  }
  scroller.scrollTop = top
}

/** Keep the viewport pinned when older rows are inserted above it. */
export function scrollTopAfterPrepend(
  prevHeight: number,
  prevTop: number,
  nextHeight: number,
): number {
  const delta = nextHeight - prevHeight
  if (!Number.isFinite(delta) || delta <= 0) return prevTop
  return prevTop + delta
}
