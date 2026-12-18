/** Studio experimental prefs (developer panel). Notify StudioView to resync. */

const listeners = new Set<() => void>()

export function notifyStudioDevPrefs(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

export function subscribeStudioDevPrefs(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
