/** True when the sheet body can scroll (content taller than the viewport). */
export function isLinkedSheetScrollOverflowing(
  el: Pick<HTMLElement, 'scrollHeight' | 'clientHeight'> | null,
): boolean {
  if (!el) return false
  return el.scrollHeight > el.clientHeight + 1
}

/** Sync `is-overflowing` on a scroll container from its dimensions. */
export function syncLinkedSheetScrollOverflowClass(
  el: HTMLElement | null,
): boolean {
  if (!el) return false
  const overflowing = isLinkedSheetScrollOverflowing(el)
  el.classList.toggle('is-overflowing', overflowing)
  return overflowing
}
