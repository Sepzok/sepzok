import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
/** Opt-in: read-only code/data inspect on the Apps page (default off). */

export const ADVANCED_INSPECT_STORAGE_KEY = 'sepzok.library.advancedInspect'

export type AdvancedInspectTab = 'code' | 'data'

export type AdvancedInspectActionId = 'inspectCode' | 'inspectData'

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

export function subscribeAdvancedInspect(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function loadAdvancedInspect(): boolean {
  try {
    return hostStorageGet(ADVANCED_INSPECT_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/** @returns false when storage write failed (quota / private mode). */
export function saveAdvancedInspect(on: boolean): boolean {
  try {
    if (on) {
      hostStorageSet(ADVANCED_INSPECT_STORAGE_KEY, '1')
    } else {
      hostStorageRemove(ADVANCED_INSPECT_STORAGE_KEY)
    }
    const ok = loadAdvancedInspect() === on
    if (ok) notify()
    return ok
  } catch {
    return false
  }
}

/** View code and view data stay behind the developer toggle. */
export function buildAdvancedInspectActionIds(
  advanced: boolean,
): AdvancedInspectActionId[] {
  return advanced ? ['inspectCode', 'inspectData'] : []
}

/** Place inspect actions before delete — developer, low-frequency. */
export function insertAdvancedInspectActions<T extends { id: string }>(
  items: T[],
  inspectItems: T[],
): T[] {
  if (inspectItems.length === 0) return items
  const deleteIdx = items.findIndex((item) => item.id === 'delete')
  if (deleteIdx < 0) return [...items, ...inspectItems]
  return [
    ...items.slice(0, deleteIdx),
    ...inspectItems,
    ...items.slice(deleteIdx),
  ]
}

export function inspectTabForAction(
  id: AdvancedInspectActionId,
): AdvancedInspectTab {
  return id === 'inspectData' ? 'data' : 'code'
}
