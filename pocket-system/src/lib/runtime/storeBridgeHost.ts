import { isStoreErrorCode, storeError } from '../durableStore/appObjectStore.ts'
import { durableTreeIfReady, isTransientTree } from '../durableStore/runtime.ts'
import {
  validateStoreBridgeRequest,
  type StoreBridgeRequest,
  type StoreBridgeOptions,
} from './storeBridgeRequest.ts'

export { isStoreBridgeRequest, storeCapsFromApp, type StoreBridgeRequest } from './storeBridgeRequest.ts'

export async function handleStoreBridgeRequest(
  req: StoreBridgeRequest,
  opts: StoreBridgeOptions,
): Promise<unknown> {
  const { method } = validateStoreBridgeRequest(req, opts)
  const tree = await durableTreeIfReady()
  if (!tree || isTransientTree(tree)) {
    throw storeError('store_unavailable', '本机对象库不可用')
  }
  try {
    return await tree.runAppObjectStore(
      opts.appId,
      opts.files,
      method,
      req.params,
      opts.caps,
    )
  } catch (err) {
    if (err && typeof err === 'object' && isStoreErrorCode((err as { code?: unknown }).code)) {
      throw err
    }
    throw err
  }
}
