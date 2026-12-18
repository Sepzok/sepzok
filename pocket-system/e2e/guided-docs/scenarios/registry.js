// @ts-check
const { LOCALES } = require('../locale.js')
const { createExpenseFlow } = require('../flows/create-expense/index.js')
const { createAutoMakeFlow } = require('../flows/create-auto-make/index.js')
const { createWorkChromeFlow } = require('../flows/create-work-chrome/index.js')
const { createVoxelFlow } = require('../flows/create-voxel/index.js')
const { createPlusSheetFlow } = require('../flows/create-plus-sheet/index.js')
const { createIdeaFlow } = require('../flows/create-idea/index.js')
const { createBrainstormFlow } = require('../flows/create-brainstorm/index.js')
const { createIdeaFreezeFlow } = require('../flows/create-idea-freeze/index.js')
const { createIdeaForkFlow } = require('../flows/create-idea-fork/index.js')
const { createIdeaAgainFlow } = require('../flows/create-idea-again/index.js')
const { createIdeaPickPriorFlow } = require('../flows/create-idea-pick-prior/index.js')
const { createRemixFlow } = require('../flows/create-remix/index.js')
const { createLayoutIterateFlow } = require('../flows/create-layout-iterate/index.js')
const { createFillIterateFlow } = require('../flows/create-fill-iterate/index.js')
const { startTabsFlow } = require('../flows/start-tabs/index.js')
const { projectCodingFlow } = require('../flows/project-coding/index.js')
const {
  lightAppCompanionFlow,
} = require('../flows/light-app-companion/index.js')
const {
  studioHarnessGroupsFlow,
} = require('../flows/studio-harness-groups/index.js')
const { hostNavJankFlow } = require('../flows/host-nav-jank/index.js')
const { homeInuseFlow } = require('../flows/home-inuse/index.js')
const { homePocketFlow } = require('../flows/home-pocket/index.js')
const { dockVoiceHoldFlow } = require('../flows/dock-voice-hold/index.js')
const { chatTimelineFlow } = require('../flows/chat-timeline/index.js')
const { menuChatHistoryFlow } = require('../flows/menu-chat-history/index.js')
const {
  mobileChatAcceptanceFlow,
} = require('../flows/mobile-chat-acceptance/index.js')
const { libraryShelvesFlow } = require('../flows/library-shelves/index.js')
// Official builtin shelf is product-hidden (`isOfficialBuiltinShelfEnabled` = false).
// Re-add library-open / discover-try when that shelf returns.
// const { libraryOpenFlow } = require('../flows/library-open/index.js')
const { libraryRestoreFlow } = require('../flows/library-restore/index.js')
// const { discoverTryFlow } = require('../flows/discover-try/index.js')
const { helpCatalogFlow } = require('../flows/help-catalog/index.js')
const {
  settingsChromeFlow,
  settingsChromeDesktopHintFlow,
} = require('../flows/settings-chrome/index.js')
const { voxelOpenFlow } = require('../flows/voxel-open/index.js')
const { settingsScrollFlow } = require('../flows/settings-scroll/index.js')
const { settingsWallpaperFlow } = require('../flows/settings-wallpaper/index.js')
const { settingsLanguageFlow } = require('../flows/settings-language/index.js')
const { accountLoginFlow } = require('../flows/account-login/index.js')
const { accountSettingsLoginFlow } = require('../flows/account-settings-login/index.js')
const {
  mobileCreateDockEditFlow,
} = require('../flows/mobile-create-dock-edit/index.js')
const { privacyUploadsFlow } = require('../flows/privacy-uploads/index.js')
const { accountSessionFlow } = require('../flows/account-session/index.js')
const cloudAppBackupFlow = loadOptionalFlow('../flows/cloud-app-backup/index.js', 'cloudAppBackupFlow')
const { homeCloudScopeFlow } = require('../flows/home-cloud-scope/index.js')
const cloudCapProcessesFlow = loadOptionalFlow('../flows/cloud-cap-processes/index.js', 'cloudCapProcessesFlow')
const { planHistoryFlow } = require('../flows/plan-history/index.js')
const { guestHomeFlow } = require('../flows/guest-home/index.js')
const { parkedOverlayContinuesFlow } = require('../flows/parked-overlay-continues/index.js')
const { nearbyTransferFlow } = require('../flows/nearby-transfer/index.js')
const { openAppImportFlow } = require('../flows/open-app-import/index.js')
const { openAppReplicaFlow } = require('../flows/open-app-replica/index.js')
const {
  openAppReplicaNativeFlow,
} = require('../flows/open-app-replica-native/index.js')
const { displayCastLanFlow } = require('../flows/display-cast-lan/index.js')
const {
  mineSelfhostConnectFlow,
} = require('../flows/mine-selfhost-connect/index.js')
const { mineDevicesJoinFlow } = require('../flows/mine-devices-join/index.js')
const { mineObjectWebFlow } = require('../flows/mine-object-web/index.js')
const { mineEnvActionsFlow } = require('../flows/mine-env-actions/index.js')
const { nodeDualModeFlow } = require('../flows/node-dual-mode/index.js')
const {
  mineHostComputeFlow,
} = require('../flows/mine-host-compute/index.js')
const {
  mineHostDictationFlow,
} = require('../flows/mine-host-dictation/index.js')
const {
  mineHostSensorsFlow,
} = require('../flows/mine-host-sensors/index.js')
const {
  mineHostCameraFlow,
} = require('../flows/mine-host-camera/index.js')
const { mineRecordSyncFlow } = require('../flows/mine-record-sync/index.js')
const {
  mineCreateHandoffFlow,
} = require('../flows/mine-create-handoff/index.js')
const { createPlanLiveFlow } = require('../flows/create-plan-live/index.js')
const { demoActionInvokeFlow } = require('../flows/demo-action-invoke/index.js')
const { demoDecisionFlow } = require('../flows/demo-decision/index.js')
const {
  sessionDataDemoFlow,
} = require('../flows/session-data-demo/index.js')
const {
  mineShareScopeFlow,
} = require('../flows/mine-share-scope/index.js')
const {
  blePermissionSheetFlow,
} = require('../flows/ble-permission-sheet/index.js')
const { createActionPairByokFlow } = require('../flows/create-action-pair-byok/index.js')
const { createActionPairFlow } = require('../flows/create-action-pair/index.js')
const { createOwnAiFailFlow } = require('../flows/create-own-ai-fail/index.js')
const {
  createOwnPriorityOfficialFlow,
} = require('../flows/create-own-priority-official/index.js')
const { macDesktopGridFlow } = require('../flows/mac-desktop-grid/index.js')
const { devFormCreateFlow } = require('../flows/dev-form/index.js')
const { linkedSetupFlow } = require('../flows/linked-setup/index.js')
const cloudSetupFlow = loadOptionalFlow('../flows/cloud-setup/index.js', 'cloudSetupFlow')
const {
  webReplicaLinkedFlow,
} = require('../flows/web-replica-linked/index.js')
const {
  installBaseReplicaFlow,
} = require('../flows/install-base-replica/index.js')
const { sepzokSaasFlow } = require('../flows/sepzok-saas/index.js')
const hostedPeerOpsFlow = loadOptionalFlow('../flows/hosted-peer-ops/index.js', 'hostedPeerOpsFlow')
function loadOptionalFlow(rel, exportName) {
  try {
    return require(rel)[exportName]
  } catch (err) {
    if (err && err.code === 'MODULE_NOT_FOUND') return null
    throw err
  }
}

/** @typedef {'zh-CN' | 'en'} PocketLocale */

/** First-wave installed-app flows (no Vite mock / DEV overlay). */
const ANDROID_FLOW_IDS = new Set([
  'home-inuse',
  'start-tabs',
  'project-coding',
  'dock-voice-hold',
  'mobile-chat-acceptance',
  'light-app-companion',
  'library-shelves',
  'settings-chrome',
  'create-expense',
  'create-auto-make',
  'create-work-chrome',
  'create-idea',
  'cloud-app-backup',
  'home-cloud-scope',
  'cloud-cap-processes',
  'plan-history',
  'open-app-replica-native',
])

/** @type {((locale: PocketLocale) => any)[]} */
const FACTORIES = [
  createExpenseFlow,
  createAutoMakeFlow,
  createWorkChromeFlow,
  createVoxelFlow,
  createPlusSheetFlow,
  createIdeaFlow,
  createBrainstormFlow,
  createIdeaFreezeFlow,
  createIdeaForkFlow,
  createIdeaAgainFlow,
  createIdeaPickPriorFlow,
  createRemixFlow,
  createLayoutIterateFlow,
  createFillIterateFlow,
  startTabsFlow,
  projectCodingFlow,
  lightAppCompanionFlow,
  studioHarnessGroupsFlow,
  hostNavJankFlow,
  homeInuseFlow,
  homePocketFlow,
  dockVoiceHoldFlow,
  chatTimelineFlow,
  menuChatHistoryFlow,
  mobileChatAcceptanceFlow,
  libraryShelvesFlow,
  libraryRestoreFlow,
  helpCatalogFlow,
  settingsChromeFlow,
  settingsChromeDesktopHintFlow,
  voxelOpenFlow,
  settingsScrollFlow,
  settingsWallpaperFlow,
  settingsLanguageFlow,
  accountLoginFlow,
  accountSettingsLoginFlow,
  mobileCreateDockEditFlow,
  privacyUploadsFlow,
  accountSessionFlow,
  cloudAppBackupFlow,
  homeCloudScopeFlow,
  cloudCapProcessesFlow,
  planHistoryFlow,
  guestHomeFlow,
  parkedOverlayContinuesFlow,
  nearbyTransferFlow,
  openAppImportFlow,
  openAppReplicaFlow,
  openAppReplicaNativeFlow,
  displayCastLanFlow,
  mineSelfhostConnectFlow,
  mineDevicesJoinFlow,
  mineObjectWebFlow,
  mineEnvActionsFlow,
  nodeDualModeFlow,
  mineHostComputeFlow,
  mineHostDictationFlow,
  mineHostSensorsFlow,
  mineHostCameraFlow,
  mineRecordSyncFlow,
  mineCreateHandoffFlow,
  createPlanLiveFlow,
  demoActionInvokeFlow,
  demoDecisionFlow,
  sessionDataDemoFlow,
  mineShareScopeFlow,
  blePermissionSheetFlow,
  createActionPairFlow,
  createActionPairByokFlow,
  createOwnAiFailFlow,
  createOwnPriorityOfficialFlow,
  macDesktopGridFlow,
  devFormCreateFlow,
  linkedSetupFlow,
  cloudSetupFlow,
  webReplicaLinkedFlow,
  installBaseReplicaFlow,
  sepzokSaasFlow,
  hostedPeerOpsFlow,
].filter((factory) => typeof factory === 'function')

/**
 * DEV / contract smokes that use query gates (empty — seats use Manage → 会话视图).
 * Kept for `e2e:iter --only` / listFlowIds merge; excluded from Hub / unattended.
 * @type {((locale: PocketLocale) => any)[]}
 */
const LAB_FACTORIES = []

/**
 * @param {PocketLocale} locale
 * @param {{ includeLab?: boolean }} [opts]
 */
function flowsForLocale(locale, opts = {}) {
  const includeLab = opts.includeLab !== false
  const list = includeLab ? FACTORIES.concat(LAB_FACTORIES) : FACTORIES
  return list.map((factory) => {
    const flow = factory(locale)
    return { ...flow, android: ANDROID_FLOW_IDS.has(flow.flowId) }
  })
}

function androidFlowsForLocale(locale) {
  return flowsForLocale(locale, { includeLab: false }).filter(
    (flow) => flow.android,
  )
}

function allFlows() {
  return LOCALES.flatMap((locale) =>
    flowsForLocale(locale, { includeLab: false }),
  )
}

/**
 * Unique flow ids (without locale suffix) for --only filters.
 */
function listFlowIds() {
  return [...new Set(flowsForLocale('zh-CN').map((f) => f.flowId))]
}

module.exports = {
  FACTORIES,
  LAB_FACTORIES,
  ANDROID_FLOW_IDS,
  flowsForLocale,
  androidFlowsForLocale,
  allFlows,
  listFlowIds,
}
