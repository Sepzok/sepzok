/**
 * Align local appStorage bags with a peer host using package_key rows.
 * Desktop web and phone share this path (compose+run+store mirror).
 */
import { mayExportAppRecords, mayExportAppToMinePeer } from '../../../src/lib/mineBridge.ts'
import type {
  AppStorageSlice,
  HostSyncResult,
  StorageConflict,
  StorageRecord,
} from '../../../src/lib/replicaBridge.ts'
import {
  applyRecordsToAppStorage,
  filterLinkedRecords,
  mergeStorageRecord,
  recordsFromAppStorage,
  storageRecordId,
} from './storageRecords.ts'

export type { AppStorageSlice, HostSyncResult }
import {
  createReplicaPair,
  pullStorageFromPeer,
  pushStorageToPeer,
} from './sync.ts'

/** Linked rows allowed for mine sync (optionally filtered to one peer). */
export function filterMineExportableLinkedRecords(
  records: StorageRecord[],
  peerDeviceId?: string,
): StorageRecord[] {
  const peer = peerDeviceId?.trim()
  return filterLinkedRecords(records).filter((r) =>
    peer
      ? mayExportAppToMinePeer(r.package_key, peer)
      : mayExportAppRecords(r.package_key),
  )
}

export function localRecordsFromApps(
  apps: AppStorageSlice[],
  updatedAt = new Date().toISOString(),
  /** Default local — callers that sync must pass linked bags or filter later. */
  sync: 'local' | 'linked' = 'local',
): Map<string, StorageRecord> {
  const map = new Map<string, StorageRecord>()
  for (const app of apps) {
    const pk = app.packageKey.trim()
    if (!pk) continue
    for (const rec of recordsFromAppStorage(pk, app.appStorage, updatedAt, sync)) {
      map.set(storageRecordId(rec), rec)
    }
  }
  return map
}

function bagsFromRecords(local: Map<string, StorageRecord>): Record<string, Record<string, string>> {
  const byPackage: Record<string, Record<string, string>> = {}
  const packageKeys = new Set<string>()
  for (const rec of local.values()) packageKeys.add(rec.package_key)
  for (const pk of packageKeys) {
    byPackage[pk] = applyRecordsToAppStorage([...local.values()], pk)
  }
  return byPackage
}

/**
 * Write merged package bags back onto local apps resolved by packageKey.
 * Clears then sets so deleted remote keys leave the durable bag.
 */
export async function writeBackSyncedStorage(opts: {
  byPackage: Record<string, Record<string, string>>
  apps: Array<{ id: string; packageKey?: string | null }>
  replaceBag: (appId: string, bag: Record<string, string>) => Promise<void>
}): Promise<number> {
  let written = 0
  for (const app of opts.apps) {
    const pk = String(app.packageKey ?? '').trim()
    if (!pk) continue
    if (!Object.prototype.hasOwnProperty.call(opts.byPackage, pk)) continue
    await opts.replaceBag(app.id, opts.byPackage[pk] ?? {})
    written += 1
  }
  return written
}

function minePackageAllowed(
  packageKey: string,
  peerDeviceId?: string,
): boolean {
  const peer = peerDeviceId?.trim()
  return peer
    ? mayExportAppToMinePeer(packageKey, peer)
    : mayExportAppRecords(packageKey)
}

export async function syncAppStorageWithPeer(opts: {
  apps: AppStorageSlice[]
  peerBaseUrl: string
  ownerToken: string
  localBaseUrl: string
  /**
   * When true, only apps placed in mine space may leave / enter (E6).
   * Default false keeps existing OAP linked sync for other peers.
   */
  mineSpaceOnly?: boolean
  /** When set with mineSpaceOnly, filter export/import to this mine peer. */
  peerDeviceId?: string
  /** When set, merged bags are written to durable store for matching packageKey apps. */
  writeBack?: {
    apps: Array<{ id: string; packageKey?: string | null }>
    replaceBag: (appId: string, bag: Record<string, string>) => Promise<void>
  }
}): Promise<HostSyncResult> {
  const local = localRecordsFromApps(opts.apps)
  const peerId = opts.peerDeviceId?.trim()
  // Promote bags that this align will push (mine or linked-stranger) to
  // sync:linked for the wire — durable bags stay local until this path.
  if (opts.mineSpaceOnly) {
    for (const [id, rec] of [...local.entries()]) {
      if (
        minePackageAllowed(rec.package_key, peerId) &&
        rec.sync !== 'linked'
      ) {
        local.set(id, { ...rec, sync: 'linked' })
      }
    }
  } else {
    for (const [id, rec] of [...local.entries()]) {
      if (
        !mayExportAppRecords(rec.package_key) &&
        rec.sync !== 'linked'
      ) {
        local.set(id, { ...rec, sync: 'linked' })
      }
    }
  }
  const pair = await createReplicaPair(opts.peerBaseUrl, opts.ownerToken, opts.localBaseUrl)
  // Mine peers: mine-space only. Other peers: linked excluding mine-space (E6).
  const acceptRecord = opts.mineSpaceOnly
    ? (r: StorageRecord) => minePackageAllowed(r.package_key, peerId)
    : (r: StorageRecord) => !mayExportAppRecords(r.package_key)
  const pulled = await pullStorageFromPeer({
    localRecords: local,
    remoteBaseUrl: opts.peerBaseUrl,
    remoteToken: pair.token,
    acceptRecord,
  })
  const toPush = opts.mineSpaceOnly
    ? filterMineExportableLinkedRecords([...local.values()], peerId)
    : filterLinkedRecords([...local.values()]).filter(
        (r) => !mayExportAppRecords(r.package_key),
      )
  const pushed = await pushStorageToPeer({
    records: toPush,
    remoteBaseUrl: opts.peerBaseUrl,
    remoteToken: pair.token,
  })
  const byPackage = bagsFromRecords(local)
  let writtenBack = 0
  if (opts.writeBack) {
    const writeApps = opts.mineSpaceOnly
      ? opts.writeBack.apps.filter((a) =>
          minePackageAllowed(String(a.packageKey ?? ''), peerId),
        )
      : opts.writeBack.apps
    writtenBack = await writeBackSyncedStorage({
      byPackage,
      apps: writeApps,
      replaceBag: opts.writeBack.replaceBag,
    })
  }
  return {
    conflicts: pulled.conflicts.filter(Boolean) as StorageConflict[],
    byPackage,
    applied: pulled.applied,
    exported: pushed.exported,
    writtenBack,
  }
}

/** Merge a remote record map into local bags without HTTP (unit / offline). */
export function mergeRecordMaps(
  local: Map<string, StorageRecord>,
  remote: Iterable<StorageRecord>,
): { conflicts: StorageConflict[]; applied: number } {
  const conflicts: StorageConflict[] = []
  let applied = 0
  for (const r of remote) {
    const id = storageRecordId(r)
    const merged = mergeStorageRecord(local.get(id), r)
    local.set(id, merged.record)
    if (merged.conflict) conflicts.push(merged.conflict)
    if (merged.action === 'insert' || merged.action === 'update') applied += 1
  }
  return { conflicts, applied }
}
