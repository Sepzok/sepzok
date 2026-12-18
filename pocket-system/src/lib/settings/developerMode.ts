import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

/** Real developer-mode switch (default off). Unlocks advanced items such as the update source. */
export const DEVELOPER_MODE_STORAGE_KEY = 'sepzok.developerMode.v1'
export const DEVELOPER_MODE_EVENT = 'sepzok-developer-mode'

export function developerModeOn(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    return hostStorageGet(DEVELOPER_MODE_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setDeveloperMode(on: boolean): void {
  if (on) {
    hostStorageSet(DEVELOPER_MODE_STORAGE_KEY, '1')
  } else {
    hostStorageRemove(DEVELOPER_MODE_STORAGE_KEY)
  }
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(DEVELOPER_MODE_EVENT))
  } catch {
    /* ignore */
  }
}

/** Notifies on in-app changes and on cross-window storage writes. */
export function subscribeDeveloperMode(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === DEVELOPER_MODE_STORAGE_KEY || ev.key === null) listener()
  }
  window.addEventListener(DEVELOPER_MODE_EVENT, listener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(DEVELOPER_MODE_EVENT, listener)
    window.removeEventListener('storage', onStorage)
  }
}
