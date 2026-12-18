/** Nearest overflow parent of the chat-end sentinel. */
export const CHAT_SCROLL_PARENT_SELECTOR =
  '.studio-simple-chat-list, .panel-body, .studio-simple-chat, .studio-create-stage-making, .studio-create-drawer-body, .studio-create-process-scroll'


/** Process log scroller: modal, making stage, or the process page. */
export const PROCESS_MODAL_SCROLL_PARENT_SELECTOR =
  '.modal-body, .studio-create-stage-making, .studio-create-drawer-body, .studio-create-process-scroll'

/** Running transcript process list. Scrolls inside itself once it hits its cap. */
export const INLINE_PROCESS_SCROLL_SELECTOR = '.studio-im-inline-scroll'

/** Slack before we treat the user as having left the live tail. */
export const NEAR_SCROLL_BOTTOM_PX = 64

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

export function isNearScrollBottom(
  scroller: { scrollHeight: number; scrollTop: number; clientHeight: number },
  slackPx = NEAR_SCROLL_BOTTOM_PX,
): boolean {
  return (
    scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= slackPx
  )
}

export function scrollChatToLatest(
  endEl: HTMLElement | null,
  opts?: { behavior?: ScrollBehavior },
): void {
  if (!endEl) return
  const scroller = endEl.closest(CHAT_SCROLL_PARENT_SELECTOR)
  const behavior = opts?.behavior ?? 'auto'
  if (scroller instanceof HTMLElement) {
    applyChatScroll(scroller, behavior)
    return
  }
  endEl.scrollIntoView({ block: 'end', behavior })
}

/** Stick the process modal to its latest line. No-op without a modal body. */
export function scrollProcessModalToLatest(
  endEl: HTMLElement | null,
  opts?: { behavior?: ScrollBehavior },
): boolean {
  if (!endEl) return false
  const scroller = endEl.closest(PROCESS_MODAL_SCROLL_PARENT_SELECTOR)
  if (!scroller) return false
  applyChatScroll(scroller, opts?.behavior ?? 'auto')
  return true
}

/**
 * Running inline process: latest line stays inside the capped list.
 * The outer stage only follows while the reader is still at its bottom,
 * and that follow is bounded by the list's max-height.
 */
export function scrollRunningProcess(
  endEl: HTMLElement | null,
  follow: { inline: boolean; outer: boolean } = { inline: true, outer: true },
): boolean {
  if (!endEl) return false
  const inline = endEl.closest(INLINE_PROCESS_SCROLL_SELECTOR)
  const outer = endEl.closest(PROCESS_MODAL_SCROLL_PARENT_SELECTOR)
  if (inline && inline !== outer) {
    if (follow.inline) applyChatScroll(inline as HTMLElement)
    if (follow.outer && outer && (outer as HTMLElement).dataset.readingHistory !== 'true') {
      applyChatScroll(outer as HTMLElement)
    }
    return true
  }
  if (!follow.outer) return false
  return scrollProcessModalToLatest(endEl)
}
