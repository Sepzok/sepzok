/** Fired when chrome asks Linked to open「发现我」. */
export const LINKED_DISCOVER_SELF_EVENT = 'sepzok-linked-discover-self'

let pendingDiscoverSelf = false
const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LINKED_DISCOVER_SELF_EVENT))
  }
}

/**
 * Ask the home sheet host to open「发现我」.
 * Does not change the current home device / scope.
 */
export function requestLinkedDiscoverSelf(): void {
  pendingDiscoverSelf = true
  if (typeof window !== 'undefined') {
    const goHome = (
      window as Window & { __sepzokGoHome?: () => void }
    ).__sepzokGoHome
    if (typeof goHome === 'function') goHome()
  }
  notify()
}

export function consumeLinkedDiscoverSelfRequest(): boolean {
  if (!pendingDiscoverSelf) return false
  pendingDiscoverSelf = false
  return true
}

export function subscribeLinkedDiscoverSelf(fn: () => void): () => void {
  listeners.add(fn)
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(fn)
    }
  }
  const onEvent = () => fn()
  window.addEventListener(LINKED_DISCOVER_SELF_EVENT, onEvent)
  return () => {
    listeners.delete(fn)
    window.removeEventListener(LINKED_DISCOVER_SELF_EVENT, onEvent)
  }
}
