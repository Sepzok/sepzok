/**
 * Regenerate the files derived from plugin manifests on disk (plugins/<id>/plugin.json,
 * api.json) and channel manifests. Plugin manifests are hand-written sources; this
 * script does not rewrite them. Run it after editing a manifest, then run the checks.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assemblyPathForGeneratedFiles, loadCommercialCatalog, resolveAssemblyRoot } from './assembly-root.mjs'
import { loadMatrixSync, pluginToolExtensionPresent } from './commercial-extension.mjs'
import { allPlugins, committedOpenPlugins } from './catalog.mjs'
import {
  contractKotlin,
  ensureChannelCatalogLoaded,
  methodMapOf,
  syncOpenAndroidFiles,
} from './android-channel-build.mjs'
import { androidModuleMap } from './check.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const openRoot = join(here, '../..')
const resolvedAssembly = resolveAssemblyRoot()
const assemblyRoot = resolvedAssembly ? assemblyPathForGeneratedFiles(openRoot, resolvedAssembly) : null
const checkOnly = process.argv.includes('--check')

function stable(value) {
  return `${JSON.stringify(value, null, 2)}\n`
}

/** @type {string[]} */
const drift = []

function writeJson(path, value) {
  const next = stable(value)
  if (checkOnly) {
    let current = ''
    try {
      current = readFileSync(path, 'utf8')
    } catch {
      drift.push(`missing ${path}`)
      return
    }
    if (current !== next) drift.push(`drift ${path}`)
    return
  }
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, next)
}

function writeText(path, text) {
  if (checkOnly) {
    let current = ''
    try {
      current = readFileSync(path, 'utf8')
    } catch {
      drift.push(`missing ${path}`)
      return
    }
    if (current !== text) drift.push(`drift ${path}`)
    return
  }
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

const commercial = loadCommercialCatalog()
const plugins = allPlugins()
const openPlugins = committedOpenPlugins({ openRoot, assemblyRoot })
const commercialPlugins = plugins.filter((plugin) => plugin.distribution === 'commercial')
if (commercialPlugins.length && !assemblyRoot) {
  throw new Error('commercial plugins are on disk but SEPZOK_ASSEMBLY_ROOT is not set')
}

if (assemblyRoot && !checkOnly && pluginToolExtensionPresent('matrix-sync.mjs')) {
  // The module map below is derived from the channel manifests on disk.
  const matrix = await loadMatrixSync()
  matrix.syncChannelManifests(writeJson, openRoot, assemblyRoot)
}
const { expected, errors: moduleErrors } = androidModuleMap({ openRoot, assemblyRoot })
if (moduleErrors.length) {
  console.error(moduleErrors.join('\n'))
  process.exit(1)
}
if (assemblyRoot && pluginToolExtensionPresent('matrix-sync.mjs')) {
  await ensureChannelCatalogLoaded()
  const matrix = await loadMatrixSync()
  matrix.syncMatrixFiles(writeJson, writeText, openRoot, assemblyRoot, expected)
  const rewarded = await import('./rewarded-networks.mjs')
  rewarded.syncRewardedPluginModule(writeText, assemblyRoot)
} else {
  console.log('plugin manifests: no assembly root; commercial matrix files are out of scope')
}
if (checkOnly) {
  const kotlinPath = join(
    openRoot,
    'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/GeneratedContracts.kt',
  )
  writeText(kotlinPath, contractKotlin('GeneratedContracts', methodMapOf(openPlugins, openRoot), false))
} else {
  syncOpenAndroidFiles(writeJson, writeText, openRoot, expected, openPlugins, assemblyRoot)
}

if (checkOnly && drift.length) {
  console.error(drift.join('\n'))
  process.exit(1)
}
if (!checkOnly) {
  const scope = commercial ? `${commercialPlugins.length} commercial plugins, ` : ''
  console.log(`wrote ${openPlugins.length} open plugins, ${scope}channels in scope`)
}
