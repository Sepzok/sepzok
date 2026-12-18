/**
 * Mine-space user records: one revision chain across mine devices.
 * Online last-write updates the same key; only dual-offline forks leave two copies.
 */

import { notifyOpenMineRecord } from './openRecordLive.ts'
import type { MineRecordConflict, MineRecordRevision } from '../../../../src/lib/mineBridge.ts'
export type { MineRecordConflict, MineRecordRevision } from '../../../../src/lib/mineBridge.ts'





export function newMineRev(): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function commitMineRecord(input: {
  packageKey: string
  key: string
  value: string
  parentRev: string | null
  mineDeviceIds: string[]
  localDeviceId: string
  now?: string
}): MineRecordRevision {
  const pk = input.packageKey.trim()
  const key = input.key.trim()
  if (!pk || !key) throw new Error('packageKey and key required')
  const pendingDeliver = input.mineDeviceIds
    .map((d) => d.trim())
    .filter((d) => d && d !== input.localDeviceId)
  return {
    packageKey: pk,
    key,
    rev: newMineRev(),
    parentRev: input.parentRev,
    value: String(input.value),
    updatedAt: input.now ?? new Date().toISOString(),
    deletedAt: null,
    pendingDeliver,
  }
}

/**
 * Apply a remote revision onto local tip.
 * - Same rev → noop
 * - parent matches local tip → fast-forward (E7 / E8)
 * - both advanced from same parent while offline → conflict (E9)
 * - remote is older ancestor → noop
 */
export function applyMineRecordRemote(
  local: MineRecordRevision | undefined,
  remote: MineRecordRevision,
  opts: { bothWereOffline?: boolean } = {},
): {
  record: MineRecordRevision
  action: 'insert' | 'update' | 'noop' | 'conflict'
  conflict?: MineRecordConflict
} {
  if (!local) {
    const record = { ...remote, pendingDeliver: [] as string[] }
    notifyOpenMineRecord(record)
    return { record, action: 'insert' }
  }
  if (local.rev === remote.rev) {
    return { record: local, action: 'noop' }
  }
  if (remote.parentRev === local.rev) {
    const record = { ...remote, pendingDeliver: [] as string[] }
    notifyOpenMineRecord(record)
    return {
      record,
      action: 'update',
    }
  }
  if (local.parentRev === remote.rev) {
    return { record: local, action: 'noop' }
  }
  // Diverged: same parent, different bodies — conflict only when both offline.
  if (
    opts.bothWereOffline &&
    local.parentRev != null &&
    local.parentRev === remote.parentRev &&
    local.value !== remote.value
  ) {
    return {
      record: local,
      action: 'conflict',
      conflict: {
        packageKey: local.packageKey,
        key: local.key,
        a: local,
        b: remote,
      },
    }
  }
  // Both online path: last write wins by updatedAt on same parent fork,
  // otherwise prefer remote if newer tip without conflict UI.
  if (
    local.parentRev != null &&
    local.parentRev === remote.parentRev &&
    !opts.bothWereOffline
  ) {
    if (remote.updatedAt >= local.updatedAt) {
      const record = { ...remote, pendingDeliver: [] as string[] }
      notifyOpenMineRecord(record)
      return {
        record,
        action: 'update',
      }
    }
    return { record: local, action: 'noop' }
  }
  if (remote.updatedAt > local.updatedAt) {
    const record = { ...remote, pendingDeliver: [] as string[] }
    notifyOpenMineRecord(record)
    return {
      record,
      action: 'update',
    }
  }
  return { record: local, action: 'noop' }
}

export function markMineRecordDelivered(
  rev: MineRecordRevision,
  deviceId: string,
): MineRecordRevision {
  const id = deviceId.trim()
  return {
    ...rev,
    pendingDeliver: rev.pendingDeliver.filter((d) => d !== id),
  }
}

/** Resolve conflict by keeping one side as the next tip. */
export function resolveMineRecordConflict(
  chosen: MineRecordRevision,
  mineDeviceIds: string[],
  localDeviceId: string,
): MineRecordRevision {
  return commitMineRecord({
    packageKey: chosen.packageKey,
    key: chosen.key,
    value: chosen.value,
    parentRev: chosen.rev,
    mineDeviceIds,
    localDeviceId,
  })
}
