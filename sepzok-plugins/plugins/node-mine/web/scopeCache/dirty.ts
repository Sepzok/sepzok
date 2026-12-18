import { storageBagDigest } from './digest.ts'
import type { ScopeCacheEntry } from './types.ts'

/** True when current storage bag differs from last synced digest. */
export function isScopeCacheStorageDirty(
  entry: ScopeCacheEntry,
  currentBag: Record<string, string>,
): boolean {
  return storageBagDigest(currentBag) !== entry.syncedStorageDigest
}
