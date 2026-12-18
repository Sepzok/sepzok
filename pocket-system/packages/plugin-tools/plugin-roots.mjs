/**
 * Plugin roots: every directory that holds `plugins/<id>/` and `channels/*.json`.
 *
 * Order and roles:
 *   1. open      this repository
 *   2. assembly  SEPZOK_ASSEMBLY_ROOT (private assembly repo, unchanged)
 *   3. external  SEPZOK_PLUGIN_ROOTS (comma separated absolute paths), then sibling
 *                directories that carry the marker file `sepzok-plugins.json`, then the
 *                plugin repositories named by a `sepzok-plugin-lock.json` on those roots
 *
 * A repository whose plugin directories and channel files are already the same
 * files as an earlier root is one checkout mounted through a symlink. It is not
 * registered again.
 *
 * Discovery is not installation. A plugin ships in a build only when a channel
 * names it in its `plugins` array.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { canonicalCheckout, resolveAssemblyRoot } from './assembly-root.mjs'
import { loadChannels, loadPlugins } from './contract.mjs'
import { PLUGIN_LOCK_FILE, markerTier, readPluginLock, rootTier } from './plugin-lock.mjs'

export const PLUGIN_ROOT_MARKER = 'sepzok-plugins.json'
export const PLUGIN_ROOTS_ENV = 'SEPZOK_PLUGIN_ROOTS'

const here = dirname(fileURLToPath(import.meta.url))
const defaultOpenRoot = join(here, '../..')

/**
 * @param {string} root
 */
export function readRootMarker(root) {
  const path = join(root, PLUGIN_ROOT_MARKER)
  if (!existsSync(path)) {
    throw new Error(`${root} has no ${PLUGIN_ROOT_MARKER} marker file`)
  }
  let doc
  try {
    doc = JSON.parse(readFileSync(path, 'utf8'))
  } catch (err) {
    throw new Error(`${path} is not valid JSON: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error(`${path} must be a JSON object`)
  }
  if (doc.apiVersion !== '1') {
    throw new Error(`${path} apiVersion must be "1"`)
  }
  return doc
}

function real(path) {
  try {
    return realpathSync(path)
  } catch {
    return resolve(path)
  }
}

/**
 * Real paths of plugin directories and channel files inside one root.
 * @param {string} root
 */
function mountedPayload(root) {
  /** @type {string[]} */
  const plugins = []
  /** @type {string[]} */
  const channels = []
  const pluginsDir = join(root, 'plugins')
  const channelsDir = join(root, 'channels')
  if (existsSync(pluginsDir)) {
    for (const name of readdirSync(pluginsDir)) {
      const dir = join(pluginsDir, name)
      let stat
      try {
        stat = statSync(dir)
      } catch {
        continue
      }
      if (!stat.isDirectory()) continue
      plugins.push(real(dir))
    }
  }
  if (existsSync(channelsDir)) {
    for (const name of readdirSync(channelsDir)) {
      if (!name.endsWith('.json')) continue
      const file = join(channelsDir, name)
      if (!existsSync(file)) continue
      channels.push(real(file))
    }
  }
  return { plugins, channels }
}

/**
 * True when every plugin directory and channel file in `path` is already
 * reachable from an earlier root. An empty root is not a shadow.
 * @param {{ path: string }[]} rows
 * @param {string} path
 */
function isShadowMount(rows, path) {
  const next = mountedPayload(path)
  if (next.plugins.length === 0 && next.channels.length === 0) return false
  const havePlugins = new Set()
  const haveChannels = new Set()
  for (const row of rows) {
    const got = mountedPayload(row.path)
    for (const item of got.plugins) havePlugins.add(item)
    for (const item of got.channels) haveChannels.add(item)
  }
  return next.plugins.every((item) => havePlugins.has(item)) && next.channels.every((item) => haveChannels.has(item))
}

/**
 * Roots whose lock files a channel build must check.
 * A symlink mount keeps the channel repository off the root list, so the lock
 * that sits beside the mounted `plugins/` or `channels/` directory is included.
 * @param {{ path: string, via?: string }[]} rows
 * @returns {string[]}
 */
export function lockCarrierPaths(rows) {
  /** @type {string[]} */
  const carriers = []
  const seen = new Set()
  const add = (path) => {
    const key = real(path)
    if (seen.has(key)) return
    seen.add(key)
    carriers.push(path)
  }
  for (const row of rows) {
    if (row.via === 'lock') continue
    add(row.path)
    const payload = mountedPayload(row.path)
    for (const item of [...payload.plugins, ...payload.channels]) {
      const parent = dirname(dirname(item))
      if (existsSync(join(parent, PLUGIN_LOCK_FILE))) add(parent)
    }
  }
  return carriers
}

/**
 * Sibling directories next to the main checkout that carry the marker file.
 * A directory that is listed but has a broken marker is an error, not skipped.
 * @param {string} openRoot
 */
function siblingRoots(openRoot) {
  const main = canonicalCheckout(openRoot, 'package.json')
  const parent = dirname(main)
  /** @type {string[]} */
  const out = []
  let names = []
  try {
    names = readdirSync(parent).sort()
  } catch {
    return out
  }
  for (const name of names) {
    const dir = join(parent, name)
    let stat
    try {
      stat = statSync(dir)
    } catch {
      continue
    }
    if (!stat.isDirectory()) continue
    if (real(dir) === real(main) || real(dir) === real(openRoot)) continue
    if (!existsSync(join(dir, PLUGIN_ROOT_MARKER))) continue
    out.push(dir)
  }
  return out
}

/**
 * `includeExternal: false` lists only the open and assembly roots. Committed documents
 * (capability map, channel contract) use it so external roots never change them.
 * @param {{ openRoot?: string, assemblyRoot?: string | null, env?: Record<string, string | undefined>, includeExternal?: boolean, includeCommercialExternal?: boolean }} [input]
 * @returns {{ path: string, role: 'open' | 'assembly' | 'external', via?: 'env' | 'sibling', name?: string }[]}
 */
export function pluginRoots(input = {}) {
  const openRoot = input.openRoot ?? defaultOpenRoot
  const env = input.env ?? process.env
  const assemblyRoot =
    input.assemblyRoot === undefined ? resolveAssemblyRoot(openRoot) : input.assemblyRoot
  const includeCommercialExternal =
    Boolean(assemblyRoot) || input.includeCommercialExternal !== false
  /** @type {{ path: string, role: 'open' | 'assembly' | 'external', via?: 'env' | 'sibling', name?: string }[]} */
  const rows = [{ path: openRoot, role: 'open' }]
  const seen = new Set([real(openRoot)])
  if (assemblyRoot) {
    rows.push({ path: assemblyRoot, role: 'assembly' })
    seen.add(real(assemblyRoot))
  }
  const add = (path, via) => {
    const key = real(path)
    if (seen.has(key)) return
    const marker = readRootMarker(path)
    const tier = markerTier(marker, path)
    if (!includeCommercialExternal && tier === 'commercial') return
    if (isShadowMount(rows, path)) return
    seen.add(key)
    rows.push({
      path,
      role: 'external',
      via,
      ...(tier ? { tier } : {}),
      ...(typeof marker.name === 'string' ? { name: marker.name } : {}),
    })
  }
  const listed = String(env[PLUGIN_ROOTS_ENV] ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  const includeExternal = input.includeExternal !== false
  for (const entry of includeExternal ? listed : []) {
    if (!entry.startsWith('/')) {
      throw new Error(`${PLUGIN_ROOTS_ENV} entries must be absolute paths: ${entry}`)
    }
    if (!existsSync(entry)) {
      throw new Error(`${PLUGIN_ROOTS_ENV} entry does not exist: ${entry}`)
    }
    add(entry, 'env')
  }
  for (const dir of includeExternal ? siblingRoots(openRoot) : []) add(dir, 'sibling')
  if (includeExternal) appendLockedRepos(rows, seen, includeCommercialExternal)
  return rows
}

/**
 * Plugin repositories named by a lock file on a root discovered above.
 * A path that is already a root must agree with the lock's tier.
 * @param {{ path: string, role: string, via?: string, tier?: string }[]} rows
 * @param {Set<string>} seen
 */
function appendLockedRepos(rows, seen, includeCommercialExternal = true) {
  const carriers = rows.filter((row) => row.via !== 'lock')
  for (const carrier of carriers) {
    const lockPath = join(carrier.path, PLUGIN_LOCK_FILE)
    if (!existsSync(lockPath)) continue
    for (const repo of readPluginLock(lockPath).repos) {
      if (!includeCommercialExternal && repo.tier === 'commercial') continue
      const key = real(repo.path)
      if (seen.has(key)) {
        const existing = rows.find((row) => real(row.path) === key)
        const fixed = rootTier(existing)
        if (fixed && fixed !== repo.tier) {
          throw new Error(
            `${repo.path} is already a ${existing.role} root at tier ${fixed}, lock tier is ${repo.tier}`,
          )
        }
        if (!fixed) existing.tier = repo.tier
        continue
      }
      const marker = readRootMarker(repo.path)
      const declared = markerTier(marker, repo.path)
      if (declared && declared !== repo.tier) {
        throw new Error(`${repo.path} marker tier ${declared} does not match lock tier ${repo.tier}`)
      }
      if (isShadowMount(rows, repo.path)) continue
      seen.add(key)
      rows.push({
        path: repo.path,
        role: 'external',
        via: 'lock',
        tier: repo.tier,
        ...(repo.commit ? { commit: repo.commit } : {}),
        ...(typeof marker.name === 'string' ? { name: marker.name } : {}),
      })
    }
  }
}

/**
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 */
export function externalRoots(input) {
  return pluginRoots(input).filter((row) => row.role === 'external')
}

/**
 * Roots other than this repository.
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 */
export function extraRoots(input) {
  return pluginRoots(input).filter((row) => row.role !== 'open')
}

/**
 * Plugins grouped by the root that owns each directory. The same id in two
 * roots throws.
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 * @returns {{ root: string, role: 'open' | 'assembly' | 'external', plugins: Map<string, any> }[]}
 */
export function loadPluginsByRoot(input) {
  /** @type {Map<string, any>} */
  const seen = new Map()
  return pluginRoots(input).map((row) => {
    const plugins = loadPlugins(join(row.path, 'plugins'))
    for (const [id, plugin] of plugins) {
      const prior = seen.get(id)
      if (prior) {
        throw new Error(`plugin ${id} is declared in two roots: ${prior.dir} and ${plugin.dir}`)
      }
      seen.set(id, plugin)
    }
    return { root: row.path, role: row.role, tier: row.tier, via: row.via, plugins }
  })
}

/**
 * Every plugin, keyed by id. The same id in two roots throws.
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 * @returns {Map<string, any>}
 */
export function loadAllPlugins(input) {
  /** @type {Map<string, any>} */
  const out = new Map()
  for (const row of loadPluginsByRoot(input)) {
    for (const [id, plugin] of row.plugins) out.set(id, plugin)
  }
  return out
}

/**
 * Channels grouped by the root that owns each file. The same id in two roots throws.
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 * @returns {{ root: string, role: 'open' | 'assembly' | 'external', channels: any[] }[]}
 */
export function loadChannelsByRoot(input) {
  /** @type {Map<string, string>} */
  const owner = new Map()
  return pluginRoots(input).map((row) => {
    const channels = loadChannels(join(row.path, 'channels'))
    for (const channel of channels) {
      const prior = owner.get(channel.id)
      if (prior) {
        throw new Error(`channel ${channel.id} is declared in two roots: ${prior} and ${row.path}`)
      }
      owner.set(channel.id, row.path)
    }
    return { root: row.path, role: row.role, via: row.via, channels }
  })
}

/**
 * Every channel, sorted by id. The same id in two roots throws.
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 */
export function loadAllChannels(input) {
  return loadChannelsByRoot(input)
    .flatMap((row) => row.channels)
    .sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * Existing `<root>/plugins` directories, in root order.
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 */
export function pluginDirs(input) {
  return pluginRoots(input)
    .map((row) => join(row.path, 'plugins'))
    .filter((dir) => existsSync(dir))
}

/**
 * Existing `<root>/channels` directories, in root order.
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 */
export function channelDirs(input) {
  return pluginRoots(input)
    .map((row) => join(row.path, 'channels'))
    .filter((dir) => existsSync(dir))
}

// Build resolution has a narrower scope than manifest and lock inspection.
// Vite passes null for a community build, undefined for automatic discovery.
export function buildRootOptions(openRoot, assemblyRoot) {
  return { openRoot, assemblyRoot, includeCommercialExternal: assemblyRoot !== null }
}
