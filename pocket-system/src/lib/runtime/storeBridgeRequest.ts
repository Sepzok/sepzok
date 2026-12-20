import {
  STORE_CONNECTION_ID,
  STORE_METHODS,
  type StoreMethod,
} from './storeContract.ts'
import {
  storeError,
  type StoreCaps,
} from '../durableStore/appObjectStore.ts'
import { validateStoreRequest } from './storePermission.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'
import { rewriteOfficialConnectionId } from '../capability/officialConnectionIds.ts'
import type { PocketApp } from '../../types.ts'

export type StoreBridgeRequest = {
  source: 'sepzok-store'
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
}

const STORE_METHOD_SET = new Set<string>(STORE_METHODS)

export function isStoreBridgeRequest(data: unknown): data is StoreBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as StoreBridgeRequest
  return (
    d.source === 'sepzok-store' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string' &&
    STORE_METHOD_SET.has(d.method)
  )
}

export function storeCapsFromApp(
  app: Pick<PocketApp, 'requestedCapabilities' | 'files'>,
): StoreCaps {
  const requests = declaredRequestedCapabilities(app).filter(
    (req) => rewriteOfficialConnectionId(req.connectionId) === STORE_CONNECTION_ID,
  )
  if (!requests.length) {
    return { read: false, write: false, blob: false }
  }
  const caps = new Set<string>()
  for (const req of requests) {
    for (const cap of req.capabilities || []) caps.add(cap)
  }
  return {
    read: caps.has('store_read'),
    write: caps.has('store_write'),
    blob: caps.has('store_blob'),
  }
}

export type StoreBridgeOptions = {
  appId: string
  files: Record<string, string>
  recordContractVersion?: 1
  caps: StoreCaps
}

export function validateStoreBridgeRequest(req: StoreBridgeRequest, opts: StoreBridgeOptions) {
  const method = req.method as StoreMethod
  if (!STORE_METHOD_SET.has(method)) {
    throw storeError('store_not_implemented', `未知方法 ${req.method}`)
  }
  const schema = validateStoreRequest({
    appId: opts.appId,
    files: opts.files,
    method,
    params: req.params,
    caps: opts.caps,
  }, opts.recordContractVersion)
  return { method, schema }
}
