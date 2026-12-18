export type LibraryChannel = 'mine' | 'builtin' | 'online'
export type LibraryKind = 'apps' | 'layouts' | 'looks' | 'scenes'
export type LibraryShelf =
  | 'mine-apps'
  | 'mine-layouts'
  | 'mine-looks'
  | 'mine-scenes'
  | 'builtin-apps'
  | 'builtin-layouts'
  | 'builtin-looks'
  | 'builtin-scenes'
  | 'online-apps'
  | 'online-layouts'
  | 'online-looks'
  | 'online-scenes'
  /** @deprecated aliases — normalized to mine/builtin */
  | 'official-apps'
  | 'official-layouts'
  | 'official-looks'
  | 'official-scenes'
  | 'local-apps'
  | 'local-layouts'
  | 'local-looks'
  | 'local-scenes'
  | 'apps'
  | 'scenes'

const LIBRARY_KINDS: readonly LibraryKind[] = [
  'apps',
  'layouts',
  'looks',
  'scenes',
]

export function normalizeLibraryShelf(shelf: string): {
  channel: LibraryChannel
  kind: LibraryKind
} {
  if (shelf === 'apps') return { channel: 'mine', kind: 'apps' }
  if (shelf === 'scenes') return { channel: 'mine', kind: 'scenes' }
  const [rawChannel, rawKind] = shelf.split('-')
  const kind = (
    LIBRARY_KINDS.includes(rawKind as LibraryKind) ? rawKind : 'apps'
  ) as LibraryKind
  if (rawChannel === 'mine' || rawChannel === 'local') {
    return { channel: 'mine', kind }
  }
  if (rawChannel === 'builtin' || rawChannel === 'official') {
    // Legacy official-* deep links land on builtin (offline-safe).
    return { channel: 'builtin', kind }
  }
  if (rawChannel === 'online') {
    return { channel: 'online', kind }
  }
  return { channel: 'builtin', kind }
}

export function toLibraryShelf(
  channel: LibraryChannel,
  kind: LibraryKind,
): LibraryShelf {
  return `${channel}-${kind}`
}

export function defaultLibraryShelf(): LibraryShelf {
  return 'mine-apps'
}

export type LibraryOpenTarget =
  | { kind: 'library'; shelf: LibraryShelf }
  | { kind: 'discover' }
  | { kind: 'settings'; page: 'home-appearance' | 'archived' }

/** Old shelf ids land on a visible seat — never a hidden-only deep link. */
export function resolveLibraryOpenTarget(shelf: string): LibraryOpenTarget {
  const { channel, kind } = normalizeLibraryShelf(shelf)
  if (kind === 'layouts' || kind === 'looks' || kind === 'scenes') {
    return { kind: 'settings', page: 'home-appearance' }
  }
  if (channel === 'mine' && kind === 'apps') {
    return { kind: 'library', shelf: 'mine-apps' }
  }
  return { kind: 'discover' }
}
