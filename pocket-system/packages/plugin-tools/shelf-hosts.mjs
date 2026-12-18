/**
 * Official hosting hostnames come from the private shelf plugin host.json.
 * The open tree holds no hostnames; it derives them from the assembly checkout.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadCommercialCatalog } from './assembly-root.mjs'

/**
 * Host part of the primary and legacy hosting base URLs of a parsed shelf document.
 * @param {any} shelf
 * @returns {string[]}
 */
export function hostingHostsOf(shelf) {
  return [new URL(shelf.primary.hostingBase).host, new URL(shelf.legacy.hostingBase).host]
}

/**
 * Reads the shelf host.json named by the assembly catalog. Missing or malformed input throws.
 * @param {string} assemblyRoot
 * @returns {string[]}
 */
export function loadShelfHostingHosts(assemblyRoot) {
  const catalog = loadCommercialCatalog(assemblyRoot)
  if (!catalog || typeof catalog.shelfHostFile !== 'string') {
    throw new Error(`${assemblyRoot}/catalog/commercial.json needs shelfHostFile`)
  }
  const path = join(assemblyRoot, catalog.shelfHostFile)
  if (!existsSync(path)) throw new Error(`SEPZOK_ASSEMBLY_ROOT is set but ${path} is missing`)
  let shelf
  try {
    shelf = JSON.parse(readFileSync(path, 'utf8'))
  } catch (err) {
    throw new Error(`${path} is not valid JSON: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (typeof shelf?.primary?.hostingBase !== 'string' || typeof shelf?.legacy?.hostingBase !== 'string') {
    throw new Error(`${path} needs primary.hostingBase and legacy.hostingBase`)
  }
  return hostingHostsOf(shelf)
}
