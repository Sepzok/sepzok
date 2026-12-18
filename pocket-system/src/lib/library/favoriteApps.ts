import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export const FAVORITE_APPS_KEY = 'sepzok.favoriteAppIds.v1'
export const FAVORITE_APPS_CHANGE_EVENT = 'pocket-favorite-apps-change'

const listeners = new Set<() => void>()
/** Stable getSnapshot for useSyncExternalStore — never return a fresh [] each read. */
let snapshot: string[] = []

function setSnapshot(next: string[]): string[] {
  if (
    snapshot.length === next.length &&
    snapshot.every((id, i) => id === next[i])
  ) {
    return snapshot
  }
  snapshot = next
  return snapshot
}

function parseIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of raw) {
    if (typeof id !== 'string') continue
    const trimmed = id.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    out.push(trimmed)
  }
  return out
}

function readIds(): string[] {
  try {
    const raw = hostStorageGet(FAVORITE_APPS_KEY)
    if (!raw) return setSnapshot([])
    return setSnapshot(parseIds(JSON.parse(raw) as unknown))
  } catch {
    return setSnapshot([])
  }
}

function writeIds(ids: string[]): void {
  const next = parseIds(ids)
  hostStorageSet(FAVORITE_APPS_KEY, JSON.stringify(next))
  setSnapshot(next)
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
    window.dispatchEvent(new CustomEvent(FAVORITE_APPS_CHANGE_EVENT))
  }
}

export function listFavoriteAppIds(): string[] {
  return readIds()
}

export function isFavoriteAppId(id: string): boolean {
  const trimmed = id.trim()
  if (!trimmed) return false
  return readIds().includes(trimmed)
}

export function addFavoriteAppId(id: string): void {
  const trimmed = id.trim()
  if (!trimmed) return
  const prev = readIds()
  if (prev.includes(trimmed)) return
  writeIds([...prev, trimmed])
}

export function removeFavoriteAppId(id: string): void {
  const trimmed = id.trim()
  if (!trimmed) return
  const prev = readIds()
  const next = prev.filter((x) => x !== trimmed)
  if (next.length === prev.length) return
  writeIds(next)
}

export function toggleFavoriteAppId(id: string): boolean {
  if (isFavoriteAppId(id)) {
    removeFavoriteAppId(id)
    return false
  }
  addFavoriteAppId(id)
  return true
}

export function hydrateFavoriteAppIds(ids: readonly string[]): void {
  writeIds([...ids])
}

export function subscribeFavoriteAppIds(fn: () => void): () => void {
  listeners.add(fn)
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(fn)
    }
  }
  const onChange = () => fn()
  window.addEventListener(FAVORITE_APPS_CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(fn)
    window.removeEventListener(FAVORITE_APPS_CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}
