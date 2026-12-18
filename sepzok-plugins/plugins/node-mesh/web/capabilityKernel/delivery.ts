/**
 * Delivery receipt and technician journal. The journal never stores payload bytes.
 */
import {
  INLINE_DELIVERY_MAX_BYTES,
  type CapabilityRow,
  type DeliveryReceipt,
  type InvocationState,
} from './contract.ts'

export type JournalEntry = {
  at: number
  slot: string
  deviceName: string
  state: InvocationState
  ms: number
}

const journal: JournalEntry[] = []
const JOURNAL_CAP = 200

export function resetCapabilityJournal(): void {
  journal.length = 0
}

export function readCapabilityJournal(): readonly JournalEntry[] {
  return journal
}

export function recordCapabilityUse(entry: Omit<JournalEntry, 'at'>): void {
  journal.push({ ...entry, at: Date.now() })
  if (journal.length > JOURNAL_CAP) journal.splice(0, journal.length - JOURNAL_CAP)
}

function byteLength(value: unknown): number {
  if (typeof value !== 'string' || !value) return 0
  return value.length
}

/** Receipt from the row's blob fields. A delivery handle means the bytes already left the bridge. */
export function receiptFromRow(opts: {
  row: CapabilityRow
  body: Record<string, unknown>
  homeEnv: string
}): DeliveryReceipt {
  const handle =
    typeof opts.body.deliveryHandle === 'string' ? opts.body.deliveryHandle : ''
  if (handle) {
    const typed =
      typeof opts.body.deliveryContentType === 'string'
        ? opts.body.deliveryContentType
        : opts.row.blobFields[0]?.contentType || 'application/octet-stream'
    return {
      homeEnv: opts.homeEnv,
      shape: 'file',
      handle,
      contentType: typed,
      bytes: 0,
    }
  }
  let bytes = 0
  let contentType = 'application/json'
  for (const blob of opts.row.blobFields) {
    const n = byteLength(opts.body[blob.field])
    if (n > bytes) {
      bytes = n
      contentType = blob.contentType
    }
  }
  return {
    homeEnv: opts.homeEnv,
    shape: 'inline',
    handle: 'inline',
    contentType,
    bytes,
  }
}

/**
 * Web path: oversized blob fields become an object URL before the receipt.
 * Native callers already replaced the field with deliveryHandle.
 */
export async function spillOversizedBlobs(
  row: CapabilityRow,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (typeof body.deliveryHandle === 'string' && body.deliveryHandle) return body
  const next: Record<string, unknown> = { ...body }
  for (const blob of row.blobFields) {
    const raw = next[blob.field]
    if (typeof raw !== 'string' || raw.length <= INLINE_DELIVERY_MAX_BYTES) continue
    const handle = objectUrlForBase64(raw, blob.contentType)
    if (!handle) continue
    delete next[blob.field]
    next.deliveryHandle = handle
    next.deliveryContentType = blob.contentType
  }
  return next
}

function objectUrlForBase64(raw: string, contentType: string): string | null {
  const urlApi = URL as unknown as { createObjectURL?: (blob: Blob) => string }
  if (typeof Blob === 'undefined' || typeof atob !== 'function' || !urlApi.createObjectURL) {
    return null
  }
  const binary = atob(raw)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return urlApi.createObjectURL(new Blob([bytes], { type: contentType }))
}

/** Inline field, or the bytes behind deliveryHandle. A missing handle fails visibly. */
export { readDeliveredBlob } from '../../../../src/lib/meshBridge.ts'
