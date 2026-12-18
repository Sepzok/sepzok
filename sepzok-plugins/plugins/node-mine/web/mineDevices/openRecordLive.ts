/**
 * E10: when a user record is open, apply arriving revisions without a manual refresh.
 */

import type { MineRecordRevision } from './recordSync.ts'
import type { MineRecordSyncStatus } from '../../../../src/lib/mineBridge.ts'
export type { MineRecordSyncStatus } from '../../../../src/lib/mineBridge.ts'



const listeners = new Map<string, Set<(rev: MineRecordRevision) => void>>()
const packageListeners = new Map<
  string,
  Set<(rev: MineRecordRevision) => void>
>()

function topicKey(packageKey: string, key: string): string {
  return `${packageKey.trim()}\u0000${key.trim()}`
}

/** Subscribe while a record is open. Returns unsubscribe. */
export function subscribeOpenMineRecord(
  packageKey: string,
  key: string,
  onRev: (rev: MineRecordRevision) => void,
): () => void {
  if (!packageKey.trim() || !key.trim()) return () => {}
  const id = topicKey(packageKey, key)
  let set = listeners.get(id)
  if (!set) {
    set = new Set()
    listeners.set(id, set)
  }
  set.add(onRev)
  return () => {
    set!.delete(onRev)
    if (set!.size === 0) listeners.delete(id)
  }
}

/**
 * Subscribe to every key under a package (open light-app runtime).
 * Fires for the same revisions as per-key subscribe.
 */
export function subscribeOpenMinePackage(
  packageKey: string,
  onRev: (rev: MineRecordRevision) => void,
): () => void {
  const pk = packageKey.trim()
  if (!pk) return () => {}
  let set = packageListeners.get(pk)
  if (!set) {
    set = new Set()
    packageListeners.set(pk, set)
  }
  set.add(onRev)
  return () => {
    set!.delete(onRev)
    if (set!.size === 0) packageListeners.delete(pk)
  }
}

/** Notify open viewers that a newer revision arrived. */
export function notifyOpenMineRecord(rev: MineRecordRevision): void {
  const set = listeners.get(topicKey(rev.packageKey, rev.key))
  if (set) {
    for (const fn of set) {
      try {
        fn(rev)
      } catch {
        /* viewer error must not break sync */
      }
    }
  }
  const pkg = packageListeners.get(rev.packageKey.trim())
  if (pkg) {
    for (const fn of pkg) {
      try {
        fn(rev)
      } catch {
        /* viewer error must not break sync */
      }
    }
  }
}

export function mineRecordSyncStatus(input: {
  pendingDeliver: string[]
  conflict?: boolean
  inFlight?: boolean
}): MineRecordSyncStatus {
  if (input.conflict) return 'conflict'
  if (input.inFlight) return 'syncing'
  if (input.pendingDeliver.length > 0) return 'peer_pending'
  return 'synced'
}

/** Test / teardown helper. */
export function clearOpenMineRecordListeners(): void {
  listeners.clear()
  packageListeners.clear()
}
