/** Fired when settings (or another surface) asks Linked to open「连接设备」. */
export const LINKED_CONNECT_OTHER_EVENT = 'sepzok-linked-connect-other'

let pendingOpenDevices = false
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
    window.dispatchEvent(new CustomEvent(LINKED_CONNECT_OTHER_EVENT))
  }
}

/**
 * Ask the home sheet host to open the nearby / pair sheet.
 * Does not change the current home device / scope.
 */
export function requestLinkedConnectOther(): void {
  pendingOpenDevices = true
  if (typeof window !== 'undefined') {
    const goHome = (
      window as Window & { __sepzokGoHome?: () => void }
    ).__sepzokGoHome
    if (typeof goHome === 'function') goHome()
  }
  notify()
}

/** Linked host consumes a pending open once (sheet). */
export function consumeLinkedConnectOtherRequest(): boolean {
  if (!pendingOpenDevices) return false
  pendingOpenDevices = false
  return true
}

export function subscribeLinkedConnectOther(fn: () => void): () => void {
  listeners.add(fn)
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(fn)
    }
  }
  const onEvent = () => fn()
  window.addEventListener(LINKED_CONNECT_OTHER_EVENT, onEvent)
  return () => {
    listeners.delete(fn)
    window.removeEventListener(LINKED_CONNECT_OTHER_EVENT, onEvent)
  }
}
