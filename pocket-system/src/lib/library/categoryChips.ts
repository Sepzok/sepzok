import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
/** Apps-surface flag: show the category chip row (default off). */

export const CATEGORY_CHIPS_STORAGE_KEY = 'sepzok.library.categoryChipsOpen'

export function loadCategoryChipsOpen(): boolean {
  try {
    return hostStorageGet(CATEGORY_CHIPS_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/** @returns false when storage write failed (quota / private mode). */
export function saveCategoryChipsOpen(on: boolean): boolean {
  try {
    if (on) {
      hostStorageSet(CATEGORY_CHIPS_STORAGE_KEY, '1')
    } else {
      hostStorageRemove(CATEGORY_CHIPS_STORAGE_KEY)
    }
    return loadCategoryChipsOpen() === on
  } catch {
    return false
  }
}
