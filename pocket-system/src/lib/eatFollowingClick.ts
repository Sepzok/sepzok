/** Cover Android WebView’s delayed compatibility click (~300ms). */
export const EAT_FOLLOWING_CLICK_MS = 420

/**
 * Swallow synthetic clicks that follow a swipe or hold.
 * Attach on pointerup; keep the listener until `ms` so a delayed
 * compatibility click cannot slip through after an earlier one.
 */
export function eatFollowingClick(
  ms = EAT_FOLLOWING_CLICK_MS,
  target: EventTarget = window,
): () => void {
  const eat = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  target.addEventListener('click', eat, { capture: true })
  const id = globalThis.setTimeout(() => {
    target.removeEventListener('click', eat, { capture: true })
  }, ms)
  return () => {
    globalThis.clearTimeout(id)
    target.removeEventListener('click', eat, { capture: true })
  }
}
