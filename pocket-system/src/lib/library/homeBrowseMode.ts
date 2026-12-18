import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export const HOME_BROWSE_MODE_KEY = 'sepzok.homeBrowseMode.v1'
export const HOME_BROWSE_MODE_CHANGE_EVENT = 'pocket-home-browse-mode-change'

export type HomeBrowseMode = 'chrono' | 'category'

const listeners = new Set<() => void>()

export function parseHomeBrowseMode(raw: unknown): HomeBrowseMode {
  return raw === 'category' ? 'category' : 'chrono'
}

export function loadHomeBrowseMode(): HomeBrowseMode {
  try {
    return parseHomeBrowseMode(hostStorageGet(HOME_BROWSE_MODE_KEY))
  } catch {
    return 'chrono'
  }
}

export function saveHomeBrowseMode(mode: HomeBrowseMode): void {
  const next = parseHomeBrowseMode(mode)
  try {
    hostStorageSet(HOME_BROWSE_MODE_KEY, next)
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
    window.dispatchEvent(new CustomEvent(HOME_BROWSE_MODE_CHANGE_EVENT))
  }
}

export function subscribeHomeBrowseMode(fn: () => void): () => void {
  listeners.add(fn)
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(fn)
    }
  }
  const onChange = () => fn()
  window.addEventListener(HOME_BROWSE_MODE_CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(fn)
    window.removeEventListener(HOME_BROWSE_MODE_CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}
