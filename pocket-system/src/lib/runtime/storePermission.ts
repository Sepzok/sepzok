/**
 * sepzok.store permission hook (connection caps + future collection grants).
 * Docs: docs/LIGHT_APP_OBJECT_STORE.md §权限挂点
 */
import type { StoreMethod } from './storeContract.ts'
import { requireDbSchema, storeError, type StoreCaps } from '../durableStore/appObjectStore.ts'

export type StoreRequestContext = {
  appId: string
  files: Record<string, string>
  method: StoreMethod
  params?: Record<string, unknown>
  caps: StoreCaps
}

/** Stub: full ACL later; allow once connection caps pass. */
export function resolveStoreCollectionGrant(
  _ctx: StoreRequestContext,
  _collection: string,
  _action: 'read' | 'write',
): void {
  // no-op until in-app roles ship
}

function capForMethod(method: StoreMethod): 'read' | 'write' | 'blob' {
  if (method === 'search' || method === 'read') return 'read'
  if (method === 'create' || method === 'write' || method === 'unlink') {
    return 'write'
  }
  return 'blob'
}

/** Runs before durable IO in handleStoreBridgeRequest. */
export function assertStoreRequestAllowed(ctx: StoreRequestContext): void {
  if (ctx.method === 'recordsV2') {
    const op = ctx.params?.op
    if (typeof op !== 'string') throw storeError('store_schema_mismatch', '未知操作')
    const read = ['page', 'get', 'sum', 'count', 'value'].includes(op)
    const write = ['add', 'update', 'remove', 'set', 'forget'].includes(op)
    const file = ['fileRead', 'fileList', 'fileSave', 'fileRemove', 'fileRename'].includes(op)
    const attachments = (op === 'add' || op === 'update') &&
      Object.prototype.hasOwnProperty.call(ctx.params?.values ?? {}, 'attachments')
    if (!read && !write && !file) throw storeError('store_schema_mismatch', '未知操作')
    if (read && !ctx.caps.read || write && !ctx.caps.write || (file || attachments) && !ctx.caps.blob)
      throw storeError('store_capability_denied', '当前应用没有所需的数据权限')
    return
  }
  const need = capForMethod(ctx.method)
  if (need === 'read' && !ctx.caps.read) {
    throw storeError('store_capability_denied', '需要 store_read')
  }
  if (need === 'write' && !ctx.caps.write) {
    throw storeError('store_capability_denied', '需要 store_write')
  }
  if (need === 'blob' && !ctx.caps.blob) {
    throw storeError('store_capability_denied', '需要 store_blob')
  }
  const collection =
    typeof ctx.params?.collection === 'string'
      ? ctx.params.collection.trim()
      : ''
  if (collection) {
    const action = need === 'read' ? 'read' : 'write'
    resolveStoreCollectionGrant(ctx, collection, action)
  }
}

/** Shared by the installed bridge and both in-memory preview implementations. */
export function validateStoreRequest(ctx: StoreRequestContext, recordContractVersion?: 1) {
  assertStoreRequestAllowed(ctx)
  const schema = requireDbSchema(ctx.files)
  if (recordContractVersion === 1 &&
      ['search', 'read', 'create', 'write', 'unlink'].includes(ctx.method) && !ctx.params?.model) {
    throw storeError('store_schema_mismatch', '请指定记录模型')
  }
  return schema
}
