import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

/** Home launcher scope: mine (this device + my Sepzok peers) or linked (others). */
export const HOME_SCOPE_KEY = 'sepzok.homeScope.v1'
export const HOME_SCOPE_CHANGE_EVENT = 'pocket-home-scope-change'

export type HomeScope = 'mine' | 'linked'

const listeners = new Set<() => void>()

/**
 * Parse stored scope. `local` / `cloud` upgrade to `mine` (stage 3 home collapse).
 */
export function parseHomeScope(raw: unknown): HomeScope {
  if (raw === 'linked') return 'linked'
  // mine | local | cloud | anything else → mine
  return 'mine'
}

export function loadHomeScope(): HomeScope {
  try {
    return parseHomeScope(hostStorageGet(HOME_SCOPE_KEY))
  } catch {
    return 'mine'
  }
}

export function saveHomeScope(scope: HomeScope): void {
  const next = parseHomeScope(scope)
  try {
    hostStorageSet(HOME_SCOPE_KEY, next)
  } catch {
    return
  }
  void import('../durableStore/libraryChrome.ts').then((m) =>
    m.schedulePersistLibraryChrome(),
  )
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(HOME_SCOPE_CHANGE_EVENT))
  }
}

export function subscribeHomeScope(fn: () => void): () => void {
  listeners.add(fn)
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(fn)
    }
  }
  const onChange = () => fn()
  window.addEventListener(HOME_SCOPE_CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(fn)
    window.removeEventListener(HOME_SCOPE_CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}
