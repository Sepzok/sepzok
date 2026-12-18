export {
  isInitialHostReconcilePending,
  markInitialHostReconcileComplete,
  resetHostBootstrapForTests,
} from './hostBootstrap.ts'
export {
  CAPABILITY_FIBER_EVENT,
  disposeFiber,
  getFiber,
  getGatewayFiber,
  listFibers,
  resetFibersForTests,
  setFiber,
  subscribeFibers,
} from './fiber.ts'
export {
  formatGatewayFailureForAgent,
  isStructuredGatewayFailureText,
  toGatewayFailure,
} from './errors.ts'
export {
  disposeConnectionFiber,
  ensureGatewayFiber,
  ensureHostPluginFetch,
  noteConnectionOutcome,
  noteSyncError,
  noteSyncOk,
  noteSyncSkip,
  probeGatewayFiber,
  reconcileHostPluginsFromCache,
  resetHostPluginFetchForTests,
  startCapabilityKernel,
  startHostPluginRuntime,
} from './kernel.ts'
export {
  applyHostPlugin,
  disposeHostPlugin,
  injectHostSpace,
  isHostPluginApplied,
  isHostSpaceActive,
  listAppliedHostPluginIds,
  listRegisteredHostPlugins,
  pluginRequiredServices,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
  subscribeHostPlugins,
  unregisterHostPlugin,
} from './context.ts'
export {
  appendFacadeLog,
  clearFacadeLog,
  facadeLogRuntimeKind,
  isSlotRouterError,
  readFacadeLog,
  recordFacadeRoutingFailure,
  resetFacadeLogForTests,
  subscribeFacadeLog,
  FACADE_LOG_EVENT,
} from './facadeLog.ts'
export type { FacadeLogEntry, FacadeLogScope } from './facadeLog.ts'
export {
  injectHostService,
  isHostServiceActive,
  subscribeHostServices,
  HOST_SERVICE_READY_EVENT,
  HOST_SERVICE_GONE_EVENT,
} from './hostServices.ts'
export {
  listContributions,
  mergedShellTabs,
  isStartupGateActive,
} from './contributions.ts'
export {
  HOST_SLOTS,
  listSlotBackends,
  registerSlotBackend,
  unregisterSlotBackend,
  resetSlotBackendsForTests,
} from './slots.ts'
export {
  invokeHostSlot,
  resolveWiredLlmBackendId,
  resolveWiredSlmBackendId,
  resolveWiredSpeechAsrBackendId,
  resolveWiredSpeechTtsBackendId,
  resolveWiredCloudBackendId,
} from './slotRouter.ts'
export {
  computeDesiredHostPlugins,
  computePluginBlockingReason,
  reconcileHostPlugins,
  refreshAppliedHostPlugin,
} from './reconcile.ts'
export type { HostPluginBlockingReason } from './reconcile.ts'
export {
  buildLightAppCatalogRows,
} from './lightAppCatalog.ts'
export {
  clearLightAppInstancePlugin,
  syncLightAppInstancePlugin,
  resetLightAppInstanceForTests,
} from './lightAppInstance.ts'
export {
  hostSpacesForCapabilityRequest,
  hostSpacesForRequestedCapabilities,
  lightAppInstancePluginId,
  lightAppPortSpace,
} from './lightAppCapabilityMap.ts'
export {
  defaultHostPluginEnabled,
  isHostPluginUserEnabled,
  setHostPluginUserEnabled,
  subscribeHostPluginPrefs,
  resetHostPluginPrefsForTests,
  HOST_PLUGIN_PREFS_EVENT,
} from './hostPluginPrefs.ts'
export {
  isHomeInUseEditorialHeaderActive,
  resolveActiveHomeSurface,
} from './homeSurface.ts'
export type { ActiveHomeSurface } from './homeSurface.ts'
export { resolveActiveSkinId } from './appearanceSurface.ts'
export {
  capabilityBridgeInjectionAllowed,
  resolveLightAppRuntimeBridgeFlags,
  resolveLightAppRuntimeDocumentOptions,
} from './lightAppRuntimeBridges.ts'
export type { LightAppRuntimeBridgeFlags } from './lightAppRuntimeBridges.ts'
export { computeLightAppBlockingReason } from './lightAppBlocking.ts'
export type { GatewayGrantConfig } from './lightAppBlocking.ts'
export { debugHostPluginSnapshot } from './debugHostPlugins.ts'
export type { HostPluginDebugSnapshot } from './debugHostPlugins.ts'
export {
  parseHostPluginManifest,
  manifestProvidesAllowed,
  HOST_PLUGIN_PERMISSION_SPACES,
} from './hostPluginManifest.ts'
export type { HostPluginManifest } from './hostPluginManifest.ts'
export {
  syncHostPluginInstances,
  syncBundledGatewayHostPlugins,
  GATEWAY_HOST_PLUGIN_PREFIX,
} from './plugins/hostPluginGateway.ts'
export {
  buildHostPluginManageCatalog,
  buildHostPluginManageRow,
  buildHostPluginCatalogSections,
  contributionPointLabelKey,
  hostPluginManageRowsByGroup,
  primaryHostPluginRows,
  variantHostPluginNodes,
} from './hostPluginCatalog.ts'
export type {
  HostImpactItem,
  HostPluginCatalogSection,
  HostPluginManageGroup,
  HostPluginManageMode,
  HostPluginManageNode,
  HostPluginManageRow,
  HostPluginRuntimeStatus,
} from './hostPluginCatalog.ts'
export {
  OFFICIAL_PLUGIN_CATALOG,
  catalogMetaForHomePreset,
  catalogMetaForPluginId,
  catalogMetaForSkin,
  catalogMetaForUserSkin,
  defaultGroupTitleKey,
  resolveHostPluginCatalogMeta,
} from './hostPluginMeta.ts'
export type {
  HostPluginCatalogMeta,
  HostPluginCatalogTier,
  ResolvedHostPluginCatalogMeta,
} from './hostPluginMeta.ts'
export {
  adoptHostConnections,
  shouldAdoptConnectionSnapshot,
  syncConnectionPluginInstances,
} from './plugins/connections.ts'
export {
  communityTemplates,
  getCapabilityPackage,
  listCapabilityPackages,
  officialHostPackages,
} from './packages/catalog.ts'
export {
  installCapabilityTemplate,
  isHttpBaseUrl,
  resolveTemplateInstallFields,
} from './packages/install.ts'
export { INVOKE_STYLE_CONTRACT, isKnownInvokeStyle } from './adapters/registry.ts'
export { applyJsonMap } from './adapters/jsonMap.ts'
export {
  HOST_PLUGINS,
  HOST_SPACES,
  getHostPlugin,
  hostPluginRequirementsMet,
  hostPluginsByKind,
  hostPluginsProviding,
  isHttpCapabilityConnection,
  isMcpCapabilityConnection,
  listHostPlugins,
  resolveHostPluginState,
} from './hostPlugins.ts'
export type {
  HostLayer,
  HostPlugin,
  HostPluginKind,
  HostPluginConnectionHint,
  HostPluginStatusInput,
  LlmForm,
  SpeechDirection,
} from './hostPlugins.ts'
export type {
  CapabilityPackage,
  ConnectionFiber,
  FiberState,
  GatewayFailure,
  InvokeStyleId,
} from './types.ts'
export { GATEWAY_FIBER_ID, INVOKE_STYLE_IDS } from './types.ts'
