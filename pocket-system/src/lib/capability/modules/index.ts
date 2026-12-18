export { LLM_ONLINE_MODULE_ID, ENGINE_PACK_IDS } from './ids.ts'
export { OFFICIAL_CAPABILITY_MODULES } from './official.ts'
export {
  registerCapabilityModule,
  unregisterCapabilityModule,
  registerOfficialCapabilityModules,
  resetCapabilityModulesForTests,
  listCapabilityModules,
  subscribeCapabilityModules,
  getCapabilityModule,
  isCapabilityModuleInstalled,
  isCapabilityModuleEnabled,
  enabledModuleId,
  installModule,
  uninstallModule,
  noteModuleInstalled,
  setModuleEnabled,
  moduleNeedsSignIn,
} from './registry.ts'
export type {
  CapabilityModule,
  CapabilityModuleSlot,
  CapabilityModuleSource,
  CapabilityModuleInstall,
  CapabilityModuleGroupId,
} from './types.ts'
