import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { normalizeLibrarySearchQuery } from './search.ts'

const STORAGE_KEY = 'sepzok.library.search.recent'
const MAX_RECENT = 8

export function readLibrarySearchRecent(): string[] {
  const raw = hostStorageGet(STORAGE_KEY)
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((row): row is string => typeof row === 'string')
      .map((row) => normalizeLibrarySearchQuery(row))
      .filter(Boolean)
      .slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

export function pushLibrarySearchRecent(query: string): void {
  const norm = normalizeLibrarySearchQuery(query)
  if (!norm) return
  const prev = readLibrarySearchRecent().filter((row) => row !== norm)
  const next = [norm, ...prev].slice(0, MAX_RECENT)
  hostStorageSet(STORAGE_KEY, JSON.stringify(next))
}

export function clearLibrarySearchRecent(): void {
  hostStorageSet(STORAGE_KEY, JSON.stringify([]))
}