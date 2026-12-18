/**
 * Mine share membership (compat surface).
 * Scope model lives in mineShareScope.ts — default is all mine nodes.
 */

export {
  MINE_SPACE_APPS_KEY,
  MINE_SHARE_SCOPE_KEY,
  getMineShareScope,
  setMineShareScope,
  isAppInMineSpace,
  isAppSharedWithMinePeer,
  listMineSpaceAppIds,
  mayExportAppRecords,
  mayExportAppToMinePeer,
  mineAppPackageKey,
  placeAppInMineSpace,
  removeAppFromMineSpace,
  ensureMineShareScopeMigrated,
  resetMineShareScopeMigrationForTests,
  type MineShareMode,
  type MineShareScope,
} from './mineShareScope.ts'
