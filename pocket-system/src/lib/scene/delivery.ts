import { sanitizeInvokePayload } from '../invokePayloadSanitize.ts'
import { newId } from '../id'
import { assertPortPayloadSize } from './payloads.ts'
import type { PendingDelivery, PortPayload, PortSnapshot } from './types'

function scrubPortPayload(payload: PortPayload): PortPayload {
  return { ...payload, ...sanitizeInvokePayload(payload) } as PortPayload
}

export const INBOX_TTL_MS = 24 * 60 * 60 * 1000
export const INBOX_QUEUE_CAP = 8

let nowFn = (): number => Date.now()

export function setMailboxNowForTests(fn: (() => number) | null): void {
  nowFn = fn ?? (() => Date.now())
}

const pendingByApp = new Map<string, PendingDelivery[]>()
const snapshots = new Map<string, PortSnapshot>()
/** Temporary hold while picker is open (keyed by delivery staging id). */
const staging = new Map<
  string,
  { payload: PortPayload; portId: string; packageKey?: string; createdAt: number }
>()

function snapshotKey(packageKey: string, portId: string): string {
  return `${packageKey}\0${portId}`
}

function pruneQueue(appId: string, now = nowFn()): PendingDelivery[] {
  const rows = pendingByApp.get(appId)
  if (!rows?.length) {
    pendingByApp.delete(appId)
    return []
  }
  const next = rows.filter((row) => row.expiresAt > now)
  if (!next.length) pendingByApp.delete(appId)
  else pendingByApp.set(appId, next)
  return next
}

export function stageEmitPayload(
  portId: string,
  payload: PortPayload,
  packageKey?: string,
): string {
  assertPortPayloadSize(payload)
  const id = newId('pdel')
  staging.set(id, {
    payload: scrubPortPayload(payload),
    portId,
    packageKey,
    createdAt: nowFn(),
  })
  return id
}

export function takeStaging(stagingId: string): {
  payload: PortPayload
  portId: string
  packageKey?: string
} | null {
  const row = staging.get(stagingId)
  if (!row) return null
  staging.delete(stagingId)
  return row
}

export function setPendingDelivery(input: {
  targetAppId: string
  packageKey: string
  portId: string
  payload: PortPayload
}): PendingDelivery {
  assertPortPayloadSize(input.payload)
  const now = nowFn()
  const row: PendingDelivery = {
    id: newId('pdel'),
    targetAppId: input.targetAppId,
    packageKey: input.packageKey,
    portId: input.portId,
    payload: scrubPortPayload(input.payload),
    createdAt: now,
    expiresAt: now + INBOX_TTL_MS,
  }
  const queue = pruneQueue(input.targetAppId, now)
  queue.push(row)
  while (queue.length > INBOX_QUEUE_CAP) queue.shift()
  pendingByApp.set(input.targetAppId, queue)
  return row
}

export function peekPendingDelivery(appId: string): PendingDelivery | null {
  const queue = pruneQueue(appId)
  return queue[0] || null
}

export function consumePendingDelivery(appId: string): PendingDelivery | null {
  const queue = pruneQueue(appId)
  const row = queue.shift()
  if (!row) {
    pendingByApp.delete(appId)
    return null
  }
  if (queue.length) pendingByApp.set(appId, queue)
  else pendingByApp.delete(appId)
  return row
}

export function ackPendingDelivery(appId: string, deliveryId: string): boolean {
  const queue = pruneQueue(appId)
  const at = queue.findIndex((row) => row.id === deliveryId)
  if (at < 0) return false
  queue.splice(at, 1)
  if (queue.length) pendingByApp.set(appId, queue)
  else pendingByApp.delete(appId)
  return true
}

export function clearPendingDelivery(appId: string): void {
  pendingByApp.delete(appId)
}

export function setPortSnapshot(input: {
  packageKey: string
  portId: string
  payload: PortPayload
}): PortSnapshot {
  assertPortPayloadSize(input.payload)
  const row: PortSnapshot = {
    packageKey: input.packageKey,
    portId: input.portId,
    payload: scrubPortPayload(input.payload),
    updatedAt: nowFn(),
  }
  snapshots.set(snapshotKey(input.packageKey, input.portId), row)
  return row
}

export function getPortSnapshot(
  packageKey: string,
  portId: string,
): PortSnapshot | null {
  return snapshots.get(snapshotKey(packageKey, portId)) || null
}

export function clearPortSnapshot(packageKey: string, portId: string): boolean {
  return snapshots.delete(snapshotKey(packageKey, portId))
}

export function resetPortMailboxForTests(): void {
  pendingByApp.clear()
  snapshots.clear()
  staging.clear()
  nowFn = () => Date.now()
}
