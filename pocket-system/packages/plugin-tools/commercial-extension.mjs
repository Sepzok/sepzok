/**
 * Load modules that live in the assembly private mirror during full builds.
 * Open snapshot: only listed commercialExtensionImports may use relative import().
 * Unlisted commercial modules are loaded here by repo-relative path (no plugin ids).
 */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolveAssemblyRoot } from './assembly-root.mjs'

const openRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

export function commercialExtensionMirrorPath(relPath) {
  const normalized = String(relPath).replace(/\\/g, '/').replace(/^\//, '')
  const assembly = resolveAssemblyRoot()
  if (assembly) return join(assembly, 'private', normalized)
  return join(openRoot, normalized)
}

export function commercialExtensionAvailable(relPath) {
  return existsSync(commercialExtensionMirrorPath(relPath))
}

/**
 * @param {string} relPath Repo-relative path
 */
export async function loadCommercialExtension(relPath) {
  const mirror = commercialExtensionMirrorPath(relPath)
  if (existsSync(mirror)) {
    return import(pathToFileURL(mirror).href)
  }
  const openPath = join(openRoot, relPath)
  if (existsSync(openPath)) {
    return import(pathToFileURL(openPath).href)
  }
  throw new Error(
    `Commercial extension is not available: ${relPath}. Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout for private mirror modules.`,
  )
}

const pluginToolsDir = dirname(fileURLToPath(import.meta.url))

export function pluginToolExtensionPresent(name) {
  if (existsSync(join(pluginToolsDir, name))) return true
  return commercialExtensionAvailable(`packages/plugin-tools/${name}`)
}

export async function loadMatrixSync() {
  if (existsSync(join(pluginToolsDir, 'matrix-sync.mjs'))) {
    return import(new URL('./matrix-sync.mjs', import.meta.url).href)
  }
  if (commercialExtensionAvailable('packages/plugin-tools/matrix-sync.mjs')) {
    return loadCommercialExtension('packages/plugin-tools/matrix-sync.mjs')
  }
  throw new Error(
    'matrix-sync.mjs is not available. Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.',
  )
}
