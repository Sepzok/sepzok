export {
  validateManifestUrl,
  isUpdateAvailable,
  parseAppUpdateManifest,
} from './manifest.ts'
export { decideAppUpdatePrompt, rolloutBucket } from './policy.ts'
export type { AppUpdatePromptDecision, AppUpdatePromptReason } from './policy.ts'
export {
  loadAppUpdateManifestUrl,
  saveAppUpdateManifestUrl,
  seedAppUpdateManifestUrlOnce,
  shouldRewriteRetiredOfficialAppUpdateUrl,
} from './settings.ts'
export {
  hasAppUpdateBridge,
  getLocalShellVersion,
  checkAppUpdate,
  downloadAndInstallAppUpdate,
  getAppUpdateStatus,
  cancelAppUpdate,
  requestShellInstallPermission,
  subscribeAppUpdateEvents,
} from './transport.ts'
export {
  loadAutoCheckState,
  saveAutoCheckState,
  setAutoCheckEnabled,
  clearUpdateBadge,
  isAutoCheckDue,
  pickAutoCheckDelayMs,
  performAutoCheck,
  subscribeAutoCheckBadge,
  resolveEnabledFromStored,
  stampLastCheckWithBackoff,
  AUTO_CHECK_INTERVAL_MS,
  MISSING_URL_BACKOFF_MS,
  AUTO_CHECK_DELAY_MIN_MS,
  AUTO_CHECK_DELAY_MAX_MS,
} from './autoCheck.ts'
export type { AppUpdateAutoCheckState } from './autoCheck.ts'
export { useAppUpdateAutoCheck } from './useAppUpdateAutoCheck.ts'
export {
  showAppUpdatePrompt,
  dismissAppUpdatePrompt,
  getAppUpdatePrompt,
  subscribeAppUpdatePrompt,
} from './prompt.ts'
export type {
  AppUpdatePromptKind,
  AppUpdatePromptPayload,
} from './prompt.ts'
export type {
  ShellLocalVersion,
  AppUpdateManifest,
  AppUpdateCheckResult,
  AppUpdateNativeEvent,
  AppUpdatePhase,
} from './types.ts'
export { AppUpdateError } from './types.ts'
