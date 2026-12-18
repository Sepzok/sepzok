import type { ReplicaChangeItem, ReplicaPairResponse, StorageRecord } from '../../../src/lib/replicaBridge.ts'
import { mergeStorageRecord, storageRecordId } from './storageRecords.ts'

export type { ReplicaChangeItem, ReplicaPairResponse }

export async function createReplicaPair(
  baseUrl: string,
  ownerToken: string,
  peerOrigin: string,
): Promise<ReplicaPairResponse> {
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/v1/replica/pairs`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ownerToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/vnd.open-app+json',
    },
    body: JSON.stringify({ peer_origin: peerOrigin }),
  })
  if (res.status === 401) throw new Error('replica unauthorized')
  if (!res.ok) throw new Error(`pair failed: ${res.status}`)
  return (await res.json()) as ReplicaPairResponse
}

export async function pullStorageFromPeer(opts: {
  localRecords: Map<string, StorageRecord>
  remoteBaseUrl: string
  remoteToken: string
  /** When set, skip remote rows that fail this check (mineSpaceOnly). */
  acceptRecord?: (record: StorageRecord) => boolean
}): Promise<{ conflicts: NonNullable<ReturnType<typeof mergeStorageRecord>['conflict']>[]; applied: number }> {
  const conflicts: NonNullable<ReturnType<typeof mergeStorageRecord>['conflict']>[] = []
  let applied = 0
  let cursor: string | undefined
  for (;;) {
    const q = new URLSearchParams()
    if (cursor) q.set('cursor', cursor)
    q.set('limit', '100')
    const res = await fetch(
      `${opts.remoteBaseUrl.replace(/\/$/, '')}/v1/replica/changes?${q}`,
      {
        headers: {
          Authorization: `Bearer ${opts.remoteToken}`,
          Accept: 'application/vnd.open-app+json',
        },
      },
    )
    if (res.status === 401) throw new Error('replica unauthorized')
    if (!res.ok) throw new Error(`changes failed: ${res.status}`)
    const page = (await res.json()) as {
      data: ReplicaChangeItem[]
      next_cursor: string | null
    }
    for (const item of page.data ?? []) {
      if (item.collection !== 'storage') continue
      if (opts.acceptRecord && !opts.acceptRecord(item.resource)) continue
      const id = storageRecordId(item.resource)
      const merged = mergeStorageRecord(opts.localRecords.get(id), item.resource)
      opts.localRecords.set(id, merged.record)
      if (merged.action === 'conflict' && merged.conflict) conflicts.push(merged.conflict)
      if (merged.action === 'insert' || merged.action === 'update') applied += 1
    }
    if (!page.next_cursor) break
    cursor = page.next_cursor
  }
  return { conflicts, applied }
}

/** Push local storage rows to peer via replica import (other direction of align). */
export async function pushStorageToPeer(opts: {
  records: StorageRecord[]
  remoteBaseUrl: string
  remoteToken: string
}): Promise<{ exported: number }> {
  const res = await fetch(`${opts.remoteBaseUrl.replace(/\/$/, '')}/v1/replica/import`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.remoteToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/vnd.open-app+json',
    },
    body: JSON.stringify({ storage: opts.records }),
  })
  if (res.status === 401) throw new Error('replica unauthorized')
  if (!res.ok) throw new Error(`import failed: ${res.status}`)
  return { exported: opts.records.length }
}

/** Push whole Open App package tip to peer (writeback develop). */
export async function pushPackageToPeer(opts: {
  pack: Record<string, unknown>
  remoteBaseUrl: string
  remoteToken: string
}): Promise<{ exported: number }> {
  const pk = String(opts.pack.package_key || '').trim()
  if (!pk) throw new Error('package_key required')
  const res = await fetch(`${opts.remoteBaseUrl.replace(/\/$/, '')}/v1/replica/import`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.remoteToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/vnd.open-app+json',
    },
    body: JSON.stringify({ packages: [opts.pack] }),
  })
  if (res.status === 401) throw new Error('replica unauthorized')
  if (!res.ok) throw new Error(`package import failed: ${res.status}`)
  return { exported: 1 }
}
