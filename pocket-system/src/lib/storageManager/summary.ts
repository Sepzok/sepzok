import type { StorageInventory, StorageItem } from './types.ts'

export function isReplaceableFile(item: StorageItem) {
  return item.group === 'disk' && item.action === 'clear' && item.kind !== 'app-data'
}

/** The browser estimate overlaps the inventory. Neither it nor RAM is a disk item. */
export function summarizeStorage({ items }: StorageInventory) {
  let used = 0
  let reclaimable = 0
  let usedKnown = true
  let reclaimableKnown = true
  for (const item of items) {
    if (item.group !== 'disk') continue
    // User progress and notes are never counted as replaceable downloads.
    const replaceable = isReplaceableFile(item)
    if (item.bytes == null || !Number.isFinite(item.bytes) || item.bytes < 0) {
      usedKnown = false
      if (replaceable) reclaimableKnown = false
      continue
    }
    used += item.bytes
    if (replaceable) reclaimable += item.bytes
  }
  return {
    used: usedKnown ? used : null,
    reclaimable: reclaimableKnown ? reclaimable : null,
  }
}

/** Empty list means no snapshots. A malformed date must not imply an empty list. */
export function latestBackupTime(rows: readonly { createdAt: number }[]): number | null {
  let latest: number | null = null
  for (const { createdAt } of rows) {
    if (!Number.isFinite(createdAt) || createdAt <= 0 || !Number.isFinite(new Date(createdAt).getTime())) {
      throw new Error('Invalid backup date')
    }
    latest = Math.max(latest ?? 0, createdAt)
  }
  return latest
}
