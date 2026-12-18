import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
export const LIBRARY_APP_LAYOUT_KEY = 'sepzok.library.appLayout'

export const LIBRARY_APP_LAYOUTS = ['grid', 'list'] as const

export type LibraryAppLayout = (typeof LIBRARY_APP_LAYOUTS)[number]

export const DEFAULT_LIBRARY_APP_LAYOUT: LibraryAppLayout = 'grid'

export function normalizeLibraryAppLayout(value: unknown): LibraryAppLayout {
  return value === 'list' ? 'list' : DEFAULT_LIBRARY_APP_LAYOUT
}

export function loadLibraryAppLayout(): LibraryAppLayout {
  try {
    return normalizeLibraryAppLayout(hostStorageGet(LIBRARY_APP_LAYOUT_KEY))
  } catch {
    return DEFAULT_LIBRARY_APP_LAYOUT
  }
}

/** @returns false when storage write failed. */
export function saveLibraryAppLayout(layout: LibraryAppLayout): boolean {
  const next = normalizeLibraryAppLayout(layout)
  try {
    if (next === DEFAULT_LIBRARY_APP_LAYOUT) {
      hostStorageRemove(LIBRARY_APP_LAYOUT_KEY)
    } else {
      hostStorageSet(LIBRARY_APP_LAYOUT_KEY, next)
    }
    return loadLibraryAppLayout() === next
  } catch {
    return false
  }
}
