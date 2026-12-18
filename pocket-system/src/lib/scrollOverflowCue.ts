/** True when a scroll box still has content below the visible edge. */
export function listHasMoreBelow(
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number,
  slackPx = 4,
): boolean {
  if (clientHeight <= 0 || scrollHeight <= 0) return false
  return scrollHeight - scrollTop - clientHeight > slackPx
}
