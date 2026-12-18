import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
/**
 * Dock voice chat: show the live reply-model short name.
 * Opt-in only (`sepzok.dev.liveChatModel=1`); Settings → Developer options.
 * Default off.
 */

const STORAGE_KEY = 'sepzok.dev.liveChatModel'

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

export function subscribeLiveChatModelDisplay(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Explicit opt-in only. Default off. */
export function isLiveChatModelDisplayEnabled(): boolean {
  try {
    return hostStorageGet(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setLiveChatModelDisplayEnabled(on: boolean): void {
  try {
    if (on) hostStorageSet(STORAGE_KEY, '1')
    else hostStorageRemove(STORAGE_KEY)
  } catch {
    /* ignore */
  }
  notify()
}
