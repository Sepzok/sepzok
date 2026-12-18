/**
 * Host-bundle alias table. Each plugin that owns a kernel module lists it in
 * kernel-aliases.json. A bundle aliases that module to the absent file only
 * when none of the owning plugins are in the bundle.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HOST_BUNDLES, bundlePluginIds, isExternalBundleId, pluginIdsForBundle } from './host-bundle-index.mjs'
import { resolveAssemblyRoot } from './assembly-root.mjs'
import { buildRootOptions, pluginRoots } from './plugin-roots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
export const OPEN_ROOT = join(here, '../..')
export const GENERATED_TS = 'src/lib/capability/channelViteAliases.generated.ts'
export const ALIAS_FILE = 'kernel-aliases.json'

/**
 * Plugins live under a symlink (`openRoot/plugins` → `../sepzok-plugins/plugins`).
 * Relative imports like `../../../../src/lib/...` from a plugin file resolve through
 * `sepzok-plugins/src` (also a symlink to open `src`), not `openRoot/src`. Vite alias
 * keys are path strings — both must be registered or the implement/absent swap misses.
 *
 * @param {string} openRoot
 * @param {string} modulePath kernel-relative path, e.g. `src/lib/points/pointsOffers.ts`
 * @returns {string[]}
 */
export function kernelModuleAliasKeys(openRoot, modulePath) {
  if (typeof modulePath !== 'string' || !modulePath.startsWith('src/')) {
    throw new Error(`kernelModuleAliasKeys: modulePath must start with src/ (got ${modulePath})`)
  }
  const keys = [resolve(openRoot, modulePath)]
  const siblingRoot = resolve(openRoot, '../sepzok-plugins')
  if (existsSync(join(siblingRoot, 'src'))) {
    const viaSibling = resolve(siblingRoot, modulePath)
    if (viaSibling !== keys[0]) keys.push(viaSibling)
  }
  return keys
}

/**
 * @param {Record<string, string> | Map<string, string>} aliasMap
 * @param {string} openRoot
 * @param {string} modulePath
 * @param {string} target absolute path of the replacement module
 */
export function applyKernelModuleAlias(aliasMap, openRoot, modulePath, target) {
  for (const key of kernelModuleAliasKeys(openRoot, modulePath)) {
    if (aliasMap instanceof Map) aliasMap.set(key, target)
    else aliasMap[key] = target
  }
}

/**
 * @param {string} root
 * @param {{ id: string, aliasPath: string }[]} out
 */
function walkPlugins(root, out) {
  const dir = join(root, 'plugins')
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const pluginDir = join(dir, name)
    if (!statSync(pluginDir).isDirectory()) continue
    const aliasPath = join(pluginDir, ALIAS_FILE)
    if (!existsSync(aliasPath)) continue
    out.push({ id: name, aliasPath })
  }
}

/**
 * @param {string} openRoot
 * @param {string} assemblyRoot
 * @param {string[]} [externalRoots] only external channel bundles pass these
 */
export function collectKernelAliases(openRoot, assemblyRoot, externalRoots = []) {
  /** @type {{ id: string, aliasPath: string }[]} */
  const decls = []
  walkPlugins(openRoot, decls)
  if (assemblyRoot) walkPlugins(assemblyRoot, decls)
  for (const path of externalRoots) walkPlugins(path, decls)
  /** @type {Map<string, { absent: string, owners: string[], implementByOwner: Map<string, string> }>} */
  const byModule = new Map()
  for (const row of decls) {
    const parsed = JSON.parse(readFileSync(row.aliasPath, 'utf8'))
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error(`${row.id} ${ALIAS_FILE} must be a non-empty array`)
    }
    for (const item of parsed) {
      if (!item || typeof item.module !== 'string' || typeof item.absent !== 'string') {
        throw new Error(`${row.id} kernel alias needs module and absent`)
      }
      if (!item.module.startsWith('src/') || !item.absent.startsWith('src/')) {
        throw new Error(`${row.id} kernel alias paths must stay under src/`)
      }
      if (!existsSync(join(openRoot, item.module)) || !existsSync(join(openRoot, item.absent))) {
        throw new Error(`${row.id} kernel alias file is missing`)
      }
      let implement = ''
      if (item.implement != null) {
        if (
          typeof item.implement !== 'string' ||
          !item.implement ||
          item.implement.startsWith('/') ||
          item.implement.split('/').includes('..')
        ) {
          throw new Error(`${row.id} kernel alias implement must be a plugin-relative path`)
        }
        implement = join(dirname(row.aliasPath), item.implement)
        if (!existsSync(implement)) throw new Error(`${row.id} kernel alias implement is missing`)
      }
      const prev = byModule.get(item.module)
      if (prev && prev.absent !== item.absent) {
        throw new Error(`${item.module} has two absent modules`)
      }
      if (!prev) {
        byModule.set(item.module, { absent: item.absent, owners: [], implementByOwner: new Map() })
      }
      const slot = byModule.get(item.module)
      if (!slot.owners.includes(row.id)) slot.owners.push(row.id)
      if (implement) slot.implementByOwner.set(row.id, implement)
    }
  }
  return byModule
}

/**
 * Plugin file that replaces the kernel module when that owner is in the bundle.
 * Absent pairs stay in the generated table; these paths are resolved at config time.
 * Dev is not a channel: a module with several owners stays on the kernel file.
 * @param {Map<string, { absent: string, owners: string[], implementByOwner: Map<string, string> }>} byModule
 * @param {Set<string>} pluginIds
 * @param {'bundle' | 'dev'} [mode]
 */
export function implementPairsForPlugins(byModule, pluginIds, mode = 'bundle') {
  /** @type {[string, string][]} */
  const pairs = []
  for (const modulePath of [...byModule.keys()].sort((a, b) => a.localeCompare(b))) {
    const row = byModule.get(modulePath)
    const present = row.owners.filter((id) => pluginIds.has(id) && row.implementByOwner.has(id))
    if (present.length > 1) {
      if (mode === 'dev') continue
      throw new Error(`${modulePath} has two implementations in one bundle`)
    }
    if (present.length === 1) pairs.push([modulePath, row.implementByOwner.get(present[0])])
  }
  return pairs
}

/**
 * @param {string} bundleId
 * @param {string} [openRoot]
 * @param {string} [assemblyRoot]
 */
export function implementPairsForBundle(bundleId, openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot()) {
  const pluginIds = bundlePluginIds(bundleId, assemblyRoot, openRoot)
  if (!pluginIds) return []
  return implementPairsForPlugins(collectKernelAliases(openRoot, assemblyRoot, aliasRootsFor(bundleId, openRoot, assemblyRoot)), pluginIds)
}

/** External channel bundles read kernel-aliases.json from every external root; shipping bundles do not. */
function aliasRootsFor(bundleId, openRoot, assemblyRoot) {
  if (!isExternalBundleId(bundleId, buildRootOptions(openRoot, assemblyRoot))) return []
  return pluginRoots(buildRootOptions(openRoot, assemblyRoot))
    .filter((row) => row.role === 'external')
    .map((row) => row.path)
}

/**
 * Absent pairs for an external channel bundle. Its plugin set is the channel's `plugins`,
 * so the table is derived here and not written beside the bundle.
 * @param {string} bundleId
 * @param {string} [openRoot]
 * @param {string | null} [assemblyRoot]
 */
export function externalBundleAliasPairs(bundleId, openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(openRoot)) {
  const pluginIds = bundlePluginIds(bundleId, assemblyRoot, openRoot)
  if (!pluginIds) throw new Error(`${bundleId} is not an external channel bundle`)
  return pairsForPlugins(
    collectKernelAliases(openRoot, assemblyRoot, aliasRootsFor(bundleId, openRoot, assemblyRoot)),
    pluginIds,
  )
}

/**
 * Dev serves every installed plugin, so each declared implement replaces its kernel module.
 * @param {string} [openRoot]
 * @param {string} [assemblyRoot]
 */
export function implementPairsForDev(openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot()) {
  if (!assemblyRoot) return []
  const byModule = collectKernelAliases(openRoot, assemblyRoot)
  /** @type {Set<string>} */
  const ids = new Set()
  for (const row of byModule.values()) {
    for (const id of row.owners) ids.add(id)
  }
  return implementPairsForPlugins(byModule, ids, 'dev')
}

/**
 * @param {Map<string, { absent: string, owners: string[] }>} byModule
 * @param {Set<string>} pluginIds
 */
export function pairsForPlugins(byModule, pluginIds) {
  /** @type {[string, string][]} */
  const pairs = []
  for (const modulePath of [...byModule.keys()].sort((a, b) => a.localeCompare(b))) {
    const row = byModule.get(modulePath)
    if (row.owners.some((id) => pluginIds.has(id))) continue
    if (row.absent === modulePath) continue
    pairs.push([modulePath, row.absent])
  }
  return pairs
}

/**
 * @param {string} [openRoot]
 * @param {string} [assemblyRoot]
 */
export function channelViteAliasTable(openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(), profiles) {
  if (!profiles) throw new Error('channel vite aliases need profiles from the matrix sync')
  const byModule = collectKernelAliases(openRoot, assemblyRoot)
  /** @type {Record<string, [string, string][]>} */
  const bundles = {}
  for (const bundle of HOST_BUNDLES) {
    bundles[bundle.id] = pairsForPlugins(byModule, pluginIdsForBundle(bundle.id, profiles))
  }
  return bundles
}

/**
 * @param {Record<string, [string, string][]>} bundles
 */
export function renderChannelViteAliases(bundles) {
  const body = JSON.stringify(bundles, null, 2)
  return `/* AUTO-GENERATED by packages/plugin-tools/channel-vite-aliases.mjs — do not edit. */

export const CHANNEL_VITE_ALIASES: Record<string, readonly (readonly [string, string])[]> = ${body}

export function aliasPairsForBundle(bundleId: string): readonly (readonly [string, string])[] {
  const pairs = (CHANNEL_VITE_ALIASES as Record<string, readonly (readonly [string, string])[]>)[bundleId]
  if (!pairs) throw new Error(\`no channel vite aliases for \${bundleId}\`)
  return pairs
}
`
}

/**
 * @param {string} [openRoot]
 * @param {string} [assemblyRoot]
 */
export function channelViteAliasErrors(openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(), profiles) {
  if (!assemblyRoot || !existsSync(join(assemblyRoot, 'plugins'))) return []
  /** @type {string[]} */
  const errors = []
  let rendered = ''
  try {
    rendered = renderChannelViteAliases(channelViteAliasTable(openRoot, assemblyRoot, profiles))
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  const path = join(openRoot, GENERATED_TS)
  const disk = existsSync(path) ? readFileSync(path, 'utf8') : ''
  if (disk !== rendered) {
    errors.push(`${GENERATED_TS} drifted from channel kernel aliases`)
  }
  return errors
}

/**
 * @param {string} [openRoot]
 * @param {string} [assemblyRoot]
 */
export function writeChannelViteAliases(openRoot = OPEN_ROOT, assemblyRoot = resolveAssemblyRoot(), profiles) {
  if (!assemblyRoot || !existsSync(join(assemblyRoot, 'plugins'))) {
    throw new Error('channel vite aliases need SEPZOK_ASSEMBLY_ROOT')
  }
  const rendered = renderChannelViteAliases(channelViteAliasTable(openRoot, assemblyRoot, profiles))
  writeFileSync(join(openRoot, GENERATED_TS), rendered)
  return rendered
}
