/** True while the library organize-assistant sheet is open (home or library). */
let open = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function publishLibraryAssistantOverlay(next: boolean): void {
  if (open === next) return
  open = next
  emit()
}

export function readLibraryAssistantOverlay(): boolean {
  return open
}

export function subscribeLibraryAssistantOverlay(
  listener: () => void,
): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
