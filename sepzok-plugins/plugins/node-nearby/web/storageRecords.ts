/**
 * Open App storage rows keyed by package_key (not instance / local app id).
 * Replicated across hosts; bridge storage.set writes these rows.
 */

import type {
  StorageConflict,
  StorageRecord,
  StorageSync,
} from '../../../src/lib/replicaBridge.ts'
import { storageRecordId } from '../../../src/lib/openAppWire.ts'

export type { StorageConflict, StorageRecord, StorageSync }
export { storageRecordId }

export function parseStorageSync(raw: unknown): StorageSync {
  if (raw === 'linked') return 'linked'
  if (raw === 'cloud') return 'cloud'
  return 'local'
}

export function mergeStorageRecord(
  local: StorageRecord | undefined,
  remote: StorageRecord,
): {
  record: StorageRecord
  action: 'insert' | 'update' | 'noop' | 'conflict'
  conflict?: StorageConflict
} {
  // Only linked rows may win via replica merge (never local or cloud).
  if (parseStorageSync(remote.sync) !== 'linked') {
    return {
      record: local ?? { ...remote, sync: 'local' },
      action: 'noop',
    }
  }
  const remoteLinked = { ...remote, sync: 'linked' as const }
  if (!local) {
    return { record: remoteLinked, action: 'insert' }
  }
  remote = remoteLinked
  if (remote.updated_at > local.updated_at) {
    return { record: { ...remote }, action: 'update' }
  }
  if (remote.updated_at < local.updated_at) {
    return { record: local, action: 'noop' }
  }
  if (remote.value === local.value && remote.deleted_at === local.deleted_at) {
    return { record: local, action: 'noop' }
  }
  return {
    record: local,
    action: 'conflict',
    conflict: { package_key: local.package_key, key: local.key, local, remote },
  }
}

/** Build enumerable records from an app's appStorage bag using package_key. */
export function recordsFromAppStorage(
  packageKey: string,
  appStorage: Record<string, string>,
  updatedAt: string,
  sync: StorageSync = 'local',
): StorageRecord[] {
  const pk = packageKey.trim()
  if (!pk) {
    throw new Error('package_key required; do not sync by local app id alone')
  }
  return Object.entries(appStorage).map(([key, value]) => ({
    package_key: pk,
    key,
    value: String(value),
    updated_at: updatedAt,
    deleted_at: null,
    sync,
  }))
}

/** Only linked rows may appear on the OAP wire (cloud never). */
export function filterLinkedRecords(records: StorageRecord[]): StorageRecord[] {
  return records.filter((r) => r.sync === 'linked')
}

/** Cloud-tier rows for CloudCapabilityProvider storage face. */
export function filterCloudRecords(records: StorageRecord[]): StorageRecord[] {
  return records.filter((r) => r.sync === 'cloud')
}

export function applyRecordsToAppStorage(
  records: StorageRecord[],
  packageKey: string,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of records) {
    if (r.package_key !== packageKey || r.deleted_at) continue
    out[r.key] = r.value
  }
  return out
}
