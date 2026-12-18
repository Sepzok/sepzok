/**
 * Writes the channel build config Gradle reads, plus the open and commercial
 * contract files that config points at.
 * plugin:check fails when a committed or assembly copy differs from this output.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assemblyPathForGeneratedFiles, resolveAssemblyRoot } from './assembly-root.mjs'
import { loadMatrixSync, pluginToolExtensionPresent } from './commercial-extension.mjs'
import { ensureChannelCatalogLoaded, syncOpenAndroidFiles } from './android-channel-build.mjs'
import { committedOpenPlugins, androidHostPluginModuleSource } from './catalog.mjs'
import { androidModuleMap } from './check.mjs'
import { writeBridgeRoles } from './bridge-roles.mjs'
import { writeAbsentCatalogs } from './generate-absent.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const openRoot = join(here, '../..')
const resolved = resolveAssemblyRoot()
const assemblyRoot = resolved ? assemblyPathForGeneratedFiles(openRoot, resolved) : null

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`)
}

function writeText(path, text) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

if (assemblyRoot && pluginToolExtensionPresent('matrix-sync.mjs')) {
  // The module map below is derived from the channel manifests on disk.
  const matrix = await loadMatrixSync()
  matrix.syncChannelManifests(writeJson, openRoot, assemblyRoot)
}
const { expected, errors } = androidModuleMap({ openRoot, assemblyRoot })
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}

if (assemblyRoot && pluginToolExtensionPresent('matrix-sync.mjs')) {
  await ensureChannelCatalogLoaded()
  const matrix = await loadMatrixSync()
  matrix.syncMatrixFiles(writeJson, writeText, openRoot, assemblyRoot, expected)
  console.log('android modules: assembly mode, matrix files synced')
} else {
  console.log('android modules: no assembly root; commercial matrix files are out of scope')
}

const openPlugins = committedOpenPlugins({ openRoot, assemblyRoot })
if (assemblyRoot) await ensureChannelCatalogLoaded()
syncOpenAndroidFiles(writeJson, writeText, openRoot, expected, openPlugins, assemblyRoot)
console.log('wrote open channel build config')

writeAbsentCatalogs(openRoot)
console.log('wrote absent catalogs')

if (assemblyRoot) {
  writeBridgeRoles(openRoot, assemblyRoot)
  console.log('wrote bridge roles')
} else {
  console.log('bridge roles: no assembly root; commercial channel lists stay as committed')
}

const hostIds = join(openRoot, 'src/lib/androidHostPlugins.generated.ts')
writeFileSync(hostIds, androidHostPluginModuleSource())
console.log(`wrote ${hostIds}`)
