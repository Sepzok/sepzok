import { hostStorageGet, hostStorageSet } from './hostStorage.ts'
import { RECENT_APPS_KEY } from './storageKeys.ts'
/** MRU list of recently run business light apps (shell app-slot switcher). */

export { RECENT_APPS_KEY }
export const RECENT_APPS_CHANGE_EVENT = 'pocket-recent-apps-change'
export const RECENT_APPS_MAX = 12

function readIds(): string[] {
  try {
    const raw = hostStorageGet(RECENT_APPS_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)
  } catch {
    return []
  }
}

function writeIds(ids: string[]): void {
  hostStorageSet(RECENT_APPS_KEY, JSON.stringify(ids))
  void import('./durableStore/libraryChrome.ts').then((m) =>
    m.schedulePersistLibraryChrome(),
  )
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RECENT_APPS_CHANGE_EVENT))
  }
}

export function listRecentAppIds(): string[] {
  return readIds()
}

/** Push a business app id to the front of the MRU (deduped, capped). */
export function pushRecentAppId(id: string): void {
  const trimmed = id.trim()
  if (!trimmed) return
  const next = [trimmed, ...readIds().filter((x) => x !== trimmed)].slice(
    0,
    RECENT_APPS_MAX,
  )
  writeIds(next)
}

export function removeRecentAppId(id: string): void {
  const trimmed = id.trim()
  if (!trimmed) return
  const next = readIds().filter((x) => x !== trimmed)
  if (next.length === readIds().length) return
  writeIds(next)
}

/** Wrap through the MRU list. Missing current → first (next) or last (prev). */
export function cycleRecentApp(
  recent: readonly { id: string }[],
  currentId: string | undefined,
  dir: 1 | -1,
): string | null {
  if (recent.length === 0) return null
  if (recent.length === 1) {
    const only = recent[0]?.id
    if (!only || only === currentId) return null
    return only
  }
  const i = currentId ? recent.findIndex((row) => row.id === currentId) : -1
  const start = i < 0 ? (dir === 1 ? -1 : 0) : i
  const next = (start + dir + recent.length) % recent.length
  return recent[next]?.id ?? null
}

export function subscribeRecentAppIds(
  listener: (ids: string[]) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const onChange = () => listener(listRecentAppIds())
  window.addEventListener(RECENT_APPS_CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(RECENT_APPS_CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}
