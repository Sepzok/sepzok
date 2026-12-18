/**
 * Shared product env for SepzokStoreHeadless as web/DSH install-base owner.
 * e2e isolation must NOT use these defaults without an explicit temp SEPZOK_DATA_DIR.
 */
import { assertPocketDataRootShape } from './sepzok-data-dir.mjs'

export const PRODUCT_REPLICA_PREFS_SUITE = 'sepzok.store.headless.product'

/**
 * Env overlay for Vite / DSH host processes that may start the replica plugin.
 * @param {string} dataRoot
 * @param {NodeJS.ProcessEnv} [base]
 */
export function productReplicaOwnerEnv(dataRoot, base = process.env) {
  const root = assertPocketDataRootShape(dataRoot)
  return {
    ...base,
    SEPZOK_DATA_DIR: root,
    SEPZOK_PREFS_SUITE:
      String(base.SEPZOK_PREFS_SUITE || '').trim() || PRODUCT_REPLICA_PREFS_SUITE,
  }
}
