import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
/**
 * Studio chat footer: token / cost line.
 * Opt-in only (`sepzok.dev.sessionUsage=1`); Settings → Developer options → Developer. Default off.
 */

const STORAGE_KEY = 'sepzok.dev.sessionUsage'

const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

export function subscribeSessionUsageDisplay(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Explicit opt-in only. Default off. */
export function isSessionUsageDisplayEnabled(): boolean {
  try {
    return hostStorageGet(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setSessionUsageDisplayEnabled(on: boolean): void {
  try {
    if (on) hostStorageSet(STORAGE_KEY, '1')
    else hostStorageRemove(STORAGE_KEY)
  } catch {
    /* ignore */
  }
  notify()
}
