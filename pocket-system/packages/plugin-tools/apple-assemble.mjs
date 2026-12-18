/**
 * Apple channel assembly (iOS / macOS). Implementation lives in generate-apple.mjs
 * and ios-info-plist.mjs; this module is the stable import path for tests and CLIs.
 */
export {
  appleBakedIdentityErrors,
  applyApple,
  buildAppleModel,
  generatedFiles,
  iosConfigurationName,
  platformsFor,
  renderAdsCnPod,
  renderIosXcconfig,
  renderKernelKeyboardXcconfig,
  renderPodfile,
  renderPodConfigurations,
  renderRegister,
  shippingPlist,
  stripShippingPlist,
} from './generate-apple.mjs'
export {
  IOS_PRIVACY_CATALOG_XML,
  IOS_PRIVACY_PLUGINS,
  iosChannelHasPrivacyKey,
  iosPrivacyPlistBlocks,
  loadIosPrivacyTemplate,
  mergeIosPrivacyPlist,
} from './ios-info-plist.mjs'
