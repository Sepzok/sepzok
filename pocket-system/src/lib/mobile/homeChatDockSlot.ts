export type HomeChatDockSlotRect = {
  left: number
  top: number
  width: number
  height: number
  bottom: number
}

let slot: HomeChatDockSlotRect | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function publishHomeChatDockSlot(rect: DOMRectReadOnly | null): void {
  const next = rect
    ? {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        bottom: rect.bottom,
      }
    : null
  if (
    slot?.left === next?.left &&
    slot?.top === next?.top &&
    slot?.width === next?.width &&
    slot?.height === next?.height &&
    slot?.bottom === next?.bottom
  ) {
    return
  }
  slot = next
  emit()
}

export function readHomeChatDockSlot(): HomeChatDockSlotRect | null {
  return slot
}

export function subscribeHomeChatDockSlot(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}