/** Host home / scene voice conversation context sheet (all host UI sizes; not library assistant). */
let open = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function publishHostChatSheet(next: boolean): void {
  if (open === next) return
  open = next
  emit()
}

export function readHostChatSheet(): boolean {
  return open
}

export function subscribeHostChatSheet(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Test hook */
export function resetHostChatSheetForTests(): void {
  open = false
  listeners.clear()
}