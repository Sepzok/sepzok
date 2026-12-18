/**
 * Channel manifest → Apple compile inputs.
 * Open channels stay under apps/ios-shell and apps/macos-store.
 * Channels loaded from the sibling assembly tree are written under that tree's
 * generated/apple directory. The open Xcode project only lists open channels,
 * plus Debug/Release kernel configs that do not name a channel.
 * A commercial project snapshot is written next to those outputs; `node generate-apple.mjs --inject`
 * copies it onto the open project for a local commercial build.
 *
 * Implementation lives in lib/ by responsibility; this module stays the stable
 * import path for CLIs and tests.
 */
import { fileURLToPath } from 'node:url'

export { resolveAssemblyRoot } from './assembly-root.mjs'

export {
  OPEN_APPLE_IDENTITY,
  MAC_APP_GROUP,
  appleBakedIdentityErrors,
  canonicalOpenRoot,
  installTypes,
  iosConfigurationName,
  iosDir,
  loadAppleScheme,
  loadCommercialIdentity,
  macDir,
  mappedAbs,
  openRoot,
  platformsFor,
  readMacRuntimeIdentity,
} from './lib/apple-identity.mjs'

export {
  buildAppleModel,
  discoverAppleFiles,
  loadAppleModel,
  openAppPluginSourceNames,
  openKeyboardSourceNames,
} from './lib/apple-model.mjs'

export {
  podsXcconfigInclude,
  renderIosXcconfig,
  renderKernelKeyboardXcconfig,
  renderKernelXcconfig,
  renderKeyboardXcconfig,
  renderMacXcconfig,
  renderRegister,
} from './lib/apple-render-xcode.mjs'

export {
  renderPbxproj,
  shippingPlist,
  stripShippingPlist,
} from './lib/apple-render-pbx.mjs'

export {
  MAC_REPLICA_PLUGIN,
  applyApple,
  generatedFiles,
  macReplicaSwiftNames,
  pruneOpenOutputs,
  refreshMacLinks,
  renderAdsCnPod,
  renderPodConfigurations,
  renderPodfile,
  sourceList,
  writeIfChanged,
} from './lib/apple-outputs.mjs'

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  import('./generate-apple-cli.mjs')
    .then(({ runAppleCli }) => runAppleCli())
    .catch((err) => {
      console.error(err)
      process.exit(1)
    })
}
