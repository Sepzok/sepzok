export type RootHostChatSurface = 'hidden' | 'home-strip' | 'conversation'

let surface: RootHostChatSurface = 'hidden'
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function publishRootHostChatSurface(next: RootHostChatSurface): void {
  if (surface === next) return
  surface = next
  emit()
}

export function readRootHostChatSurface(): RootHostChatSurface {
  return surface
}

export function subscribeRootHostChatSurface(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}