import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
/**
 * Studio technical chat panel (full transcript with tools/thinking).
 * Opt-in only (`sepzok.dev.technicalChat=1`); Settings → Developer options → Developer.
 * Default off → simplified HUD with user + assistant results only.
 */

const STORAGE_KEY = 'sepzok.dev.technicalChat'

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

export function subscribeTechnicalChat(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Explicit opt-in only. Default off. */
export function isTechnicalChatEnabled(): boolean {
  try {
    return hostStorageGet(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setTechnicalChatEnabled(on: boolean): void {
  try {
    if (on) hostStorageSet(STORAGE_KEY, '1')
    else hostStorageRemove(STORAGE_KEY)
  } catch {
    /* ignore */
  }
  notify()
}
