// Built only for the Android Studio test WebView. No native interface or persistent storage.
import { MemoryVfs } from '../durableStore/memoryVfs.ts'
import { executeStore } from '../durableStore/recordsV2.ts'
import type { StoreCaps } from '../durableStore/appObjectStore.ts'
import { STORE_METHODS } from '../runtime/storeContract.ts'
import { validateStoreRequest } from '../runtime/storePermission.ts'

export function install(schema: string, caps: StoreCaps, recordContractVersion?: 1) {
  const files = { 'db-schema.json': schema }
  const vfs = new MemoryVfs()
  let queue = Promise.resolve()
  const store = Object.fromEntries(STORE_METHODS.map(method => [method, (params: Record<string, unknown>) => {
    const result = queue.then(() => {
      const db = validateStoreRequest({ appId: 'preview', files, method, params, caps }, recordContractVersion)
      return executeStore(vfs, 'preview', db, method, params, caps)
    })
    queue = result.then(() => undefined, () => undefined)
    return result
  }]))
  const root = window as unknown as { sepzok?: { store?: typeof store } }
  ;(root.sepzok ??= {}).store = store
}
