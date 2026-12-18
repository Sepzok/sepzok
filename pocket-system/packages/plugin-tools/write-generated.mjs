/**
 * Rewrite the generated host bundle indexes and the channel alias table.
 * The shipping matrix loads these modules, so this entry point loads the matrix first.
 * Without an assembly root only the open shipping profiles and external channel bundles
 * are written, using the same profile scope as `check`.
 */
import { resolveAssemblyRoot } from './assembly-root.mjs'
import { loadMatrixSync, pluginToolExtensionPresent } from './commercial-extension.mjs'
import { OPEN_ROOT, writeChannelViteAliases, GENERATED_TS } from './channel-vite-aliases.mjs'
import { externalHostBundles, writeExternalBundleOnly, writeHostBundles } from './host-bundle-index.mjs'
import { writeExternalBridgeRoles } from './bridge-roles.mjs'
import { legacyIdEntries, renderLegacyIds, LEGACY_IDS_FILE } from './legacy-ids.mjs'
import { writeSpeechBridge } from './generate-speech-bridge.mjs'
import { loadAllPlugins } from './plugin-roots.mjs'
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const assemblyRoot = resolveAssemblyRoot()
// Legacy id table: open-tree plugins only. The table is committed in the open tree and written for every
// channel, so rows from the private assembly or from external roots never enter it.
const legacyPlugins = loadAllPlugins({ openRoot: OPEN_ROOT, assemblyRoot: null, includeExternal: false })
writeFileSync(join(OPEN_ROOT, LEGACY_IDS_FILE), renderLegacyIds(legacyIdEntries(legacyPlugins)))
console.log(`wrote ${LEGACY_IDS_FILE}`)
console.log(`wrote ${writeSpeechBridge(OPEN_ROOT)}`)
const externals = externalHostBundles({ openRoot: OPEN_ROOT, assemblyRoot })
const externalRoleTables = writeExternalBridgeRoles(OPEN_ROOT, assemblyRoot)
console.log(`wrote ${externalRoleTables} external bridge role tables`)
if (!assemblyRoot && externals.length === 0) {
  console.log('write-generated: no assembly root or external channel; host bundle and alias regeneration are out of scope')
  process.exit(0)
}
if (!pluginToolExtensionPresent('matrix-sync.mjs')) {
  // The public tree ships no shipping catalog: only external channels have bundles to write.
  console.log(`wrote ${writeExternalBundleOnly(OPEN_ROOT, assemblyRoot)} external host bundle indexes`)
  process.exit(0)
}
const matrix = await loadMatrixSync()
const profiles = assemblyRoot ? matrix.shippingCatalog().profiles : matrix.profilesInScope()
const wrote = writeHostBundles(OPEN_ROOT, assemblyRoot, profiles)
console.log(`wrote ${wrote} host bundle indexes`)
if (assemblyRoot) {
  writeChannelViteAliases(OPEN_ROOT, assemblyRoot, profiles)
  console.log(`wrote ${GENERATED_TS}`)
}
