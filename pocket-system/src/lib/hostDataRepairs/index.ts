export {
  HOST_DATA_REPAIRS,
  HOST_DATA_REPAIRS_APPLIED_KEY,
  isRepairApplied,
  listAppliedRepairIds,
  listPendingRepairs,
  markRepairApplied,
  type HostDataRepair,
  type HostDataRepairProgress,
  type HostDataRepairTarget,
} from './registry.ts'
export {
  LIGHT_APP_HOST_GLOBAL_REPAIR_ID,
  lightAppHostGlobalRepair,
} from './lightAppHostGlobalRepair.ts'
export {
  lightAppFilesNeedHostGlobalRewrite,
  rewriteLightAppHostGlobalBody,
  rewriteLightAppHostGlobals,
} from './rewriteLightAppHostGlobals.ts'
export {
  ensureHostDataRepairQueue,
  getHostDataRepairUiState,
  retryHostDataRepair,
  setHostDataRepairOnRepaired,
  subscribeHostDataRepairUi,
  type HostDataRepairUiState,
} from './controller.ts'
