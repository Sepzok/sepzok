export type {
  AppOrigin,
  OfficialShelfRole,
  OfficialSource,
  OfficialStatus,
  OfficialTemplateKind,
  OfficialTemplateMeta,
  OfficialTier,
} from './types.ts'
export {
  getOfficialTemplate,
  listOfficialTemplates,
  OFFICIAL_TEMPLATES,
} from './catalog.ts'
export {
  listBuiltinOfficialTemplates,
  registerDemoPresetLoader,
  resolveOfficialTemplateFiles,
  type ResolvedTemplateFiles,
} from './resolve.ts'
export {
  applyOfficialTemplatePayload,
  copyOfficialTemplate,
  findStaleOfficialCopy,
  legacyPresetOrigin,
  listStaleOfficialCopies,
  officialCopyCatalogVersionKey,
  officialCopyDisplayName,
  officialCopyNeedsUpdate,
  officialCopyTargetVersion,
  officialCopyTemplateId,
  staleOfficialCopyFingerprint,
  syncOfficialCopyFromTemplate,
  type SyncOfficialCopyIo,
} from './copy.ts'
export {
  canCheckOfficialCopyUpdate,
  checkOfficialCopyUpdate,
  officialCopyInstalledVersion,
  officialCopyNeedsRemoteUpdate,
  type OfficialCopyCheckResult,
} from './checkCopyUpdate.ts'
export {
  knownOfficialCatalogVersion,
  officialCatalogVersionEpoch,
  rememberOfficialCatalogVersion,
  subscribeOfficialCatalogVersions,
} from './knownCatalog.ts'
export { domainLabel } from './domainLabel.ts'
export {
  groupByShelfGroup,
  platformDemoGroup,
  shelfGroupOf,
  shelfGroupsPresent,
  shelfRowDomainOf,
  type PlatformDemoGroup,
} from './shelfGroup.ts'
export {
  categoryKinds,
  domainsPresent,
  isOfficialBuiltinShelfEnabled,
  listOfficialTemplatesForChannel,
  type OfficialShelfCategory,
  type OfficialSourceFilter,
} from './channelTemplates.ts'
export {
  TRIAL_TTL_MS,
  TRIAL_WARN_MS,
  TRIAL_SKIP_OPEN_CONFIRM_KEY,
  OFFICIAL_TRIAL_NEEDS_DOWNLOAD,
  buildTrialAppFromResolved,
  draftTrialFromBuiltin,
  draftTrialFromPackage,
  ensureTrialApp,
  ensureTrialAppFromPackage,
  excludeTrialApps,
  formatTrialExpiry,
  isOfficialTrialNeedsDownloadError,
  isTrialApp,
  isTrialExpired,
  isTrialNearExpiry,
  listTrialApps,
  loadSkipOpenTrialConfirm,
  loadTrialIfPresent,
  officialTrialNeedsDownloadError,
  purgeExpiredTrials,
  renewTrialApp,
  resetTrialToCodeVersion,
  resetTrialsToCodeVersion,
  saveSkipOpenTrialConfirm,
  shouldSkipTrialOpenConfirm,
  trialAppId,
  trialExpiryFrom,
  trialNeedsCloudRefresh,
  trialOpenConfirmBodyKey,
  trialTemplateIdFromApp,
  type ResetOneTrialResult,
  type ResetTrialsIo,
  type ResetTrialsResult,
} from './trial.ts'

import './demoPresets.ts'
