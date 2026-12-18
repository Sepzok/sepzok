export function shouldFreezeCreatePreview(moving: boolean): boolean {
  return moving
}

/** Native overlay is viewport-absolute; hide it when the work pane is off-screen. */
export function createPreviewSlotInPager(
  slot: { left: number; width: number },
  pager: { left: number; width: number },
): boolean {
  if (slot.width < 2 || pager.width < 2) return false
  return (
    slot.left < pager.left + pager.width - 2 &&
    slot.left + slot.width > pager.left + 2
  )
}

let moving = false
const listeners = new Set<() => void>()

export function isCreatePagerMoving(): boolean {
  return moving
}

export function setCreatePagerMoving(next: boolean): void {
  if (moving === next) return
  moving = next
  for (const fn of listeners) fn()
}

export function subscribeCreatePagerMoving(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function resetCreatePagerMovingForTests(): void {
  moving = false
  listeners.clear()
}
