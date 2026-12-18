/**
 * Plugin-provided guards. The kernel names no plugin id here.
 *
 * A plugin manifest may set `guards`: module paths relative to the plugin directory.
 * Each module exports any of these hooks (at least one is required):
 *
 *   checks(context)                       -> string[]
 *       Errors for the plugin contract check. Returned messages are kept verbatim.
 *   capabilityExceptions(context)         -> { profiles: { [profile]: { [capability]: { legacy, plugins } } } }
 *       Capability exceptions for the legacy matrix contract.
 *   channelPluginsFor(profile, context)   -> string[]
 *       Extra plugin ids a channel profile carries.
 *   legalPatchPluginIds(channel, context)   -> string[]
 *       Extra plugin ids whose legal patches apply to this channel.
 *   channelFromProfileExtras(profile, context) -> object
 *       Optional fields merged into a channel derived from a shipping profile.
 *
 * context = { commercial, roots }. `commercial` is the loaded assembly catalog, or null
 * when no assembly root is set. `roots` is the same root object the caller passed in.
 * A guard decides for itself whether to skip; the kernel never short-circuits on its behalf.
 *
 * Guard modules load synchronously (`require` of an ES module, Node >= 22.12). The callers
 * (catalog profile planning and the matrix contract) are synchronous, so an async import
 * would force every caller to become async.
 */
import { createRequire } from 'node:module'
import { existsSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCommercialCatalog, resolveAssemblyRoot } from './assembly-root.mjs'
import { loadPluginsByRoot } from './plugin-roots.mjs'

export const GUARDS_FIELD = 'guards'
const HOOKS = [
  'checks',
  'capabilityExceptions',
  'channelPluginsFor',
  'legalPatchPluginIds',
  'channelFromProfileExtras',
]

const requireModule = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const openRoot = join(here, '../..')

/** Roots for callers that have no roots of their own: this checkout plus the assembly named by the environment. */
export function defaultGuardRoots() {
  return { openRoot, assemblyRoot: resolveAssemblyRoot(openRoot), includeCommercialExternal: false }
}

/**
 * Same assembly resolution as plugin-roots: an omitted assemblyRoot comes from the environment.
 * Roots and context are built from one normalized object, so the guard sees the assembly the plugins were loaded from.
 * @param {{ openRoot?: string, assemblyRoot?: string | null, [key: string]: unknown }} input
 */
function prepare(input) {
  const roots = { ...input }
  if (roots.assemblyRoot === undefined) roots.assemblyRoot = resolveAssemblyRoot(roots.openRoot ?? openRoot)
  return { roots, context: { commercial: loadCommercialCatalog(roots.assemblyRoot ?? null), roots } }
}

/**
 * Loads every guard module declared by the plugins under normalized `roots`.
 * A path that leaves the plugin directory, a missing file, or a module with no hook throws.
 * @param {Parameters<typeof loadPluginsByRoot>[0]} roots
 * @returns {{ pluginId: string, file: string, mod: Record<string, unknown> }[]}
 */
function pluginGuards(roots) {
  /** @type {{ pluginId: string, file: string, mod: Record<string, unknown> }[]} */
  const out = []
  for (const row of loadPluginsByRoot(roots)) {
    for (const plugin of row.plugins.values()) {
      for (const guard of guardsOf(plugin)) out.push(guard)
    }
  }
  return out
}

/**
 * @param {any} plugin
 */
function guardsOf(plugin) {
  const list = plugin[GUARDS_FIELD]
  if (list == null) return []
  if (!Array.isArray(list) || list.some((item) => typeof item !== 'string' || item === '')) {
    throw new Error(`${plugin.id} ${GUARDS_FIELD} must be an array of module paths relative to the plugin directory`)
  }
  return list.map((rel) => {
    if (isAbsolute(rel)) throw new Error(`${plugin.id} guard ${rel} must be relative to the plugin directory`)
    const file = resolve(plugin.dir, rel)
    if (!existsSync(file)) throw new Error(`${plugin.id} guard ${rel} is missing`)
    const inside = relative(realpathSync(plugin.dir), realpathSync(file))
    if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) {
      throw new Error(`${plugin.id} guard ${rel} must stay inside the plugin directory`)
    }
    const mod = requireModule(file)
    if (!HOOKS.some((name) => typeof mod[name] === 'function')) {
      throw new Error(`${plugin.id} guard ${rel} exports none of ${HOOKS.join(', ')}`)
    }
    return { pluginId: plugin.id, file, mod }
  })
}

/**
 * Errors from every `checks` hook, in plugin order.
 * @param {Parameters<typeof loadPluginsByRoot>[0]} input
 * @returns {string[]}
 */
export function pluginGuardErrors(input) {
  const { roots, context } = prepare(input)
  /** @type {string[]} */
  const errors = []
  for (const guard of pluginGuards(roots)) {
    if (typeof guard.mod.checks !== 'function') continue
    const out = guard.mod.checks(context)
    if (!Array.isArray(out) || out.some((item) => typeof item !== 'string')) {
      throw new Error(`${guard.pluginId} guard checks must return an array of strings`)
    }
    errors.push(...out)
  }
  return errors
}

/**
 * Capability exceptions from every `capabilityExceptions` hook, merged into the
 * expected-diff shape that matrix-sync reconciles against.
 * @param {Parameters<typeof loadPluginsByRoot>[0]} input
 * @returns {{ capabilitiesNotInLegacyMatrix: never[], additions: never[], profiles: Record<string, Record<string, unknown>> }}
 */
export function pluginCapabilityExceptions(input) {
  const { roots, context } = prepare(input)
  /** @type {Record<string, Record<string, unknown>>} */
  const profiles = {}
  for (const guard of pluginGuards(roots)) {
    if (typeof guard.mod.capabilityExceptions !== 'function') continue
    const table = guard.mod.capabilityExceptions(context)
    const rows = table?.profiles && typeof table.profiles === 'object' ? table.profiles : {}
    for (const [profileId, caps] of Object.entries(rows)) {
      profiles[profileId] = { ...(profiles[profileId] || {}), ...caps }
    }
  }
  return { capabilitiesNotInLegacyMatrix: [], additions: [], profiles }
}

/**
 * Plugin ids that plugin guards add to one channel profile, in guard order.
 * @param {{ id: string }} profile
 * @param {Parameters<typeof loadPluginsByRoot>[0]} input
 * @returns {string[]}
 */
export function pluginChannelPlugins(profile, input) {
  const { roots, context } = prepare(input)
  /** @type {string[]} */
  const ids = []
  for (const guard of pluginGuards(roots)) {
    if (typeof guard.mod.channelPluginsFor !== 'function') continue
    const out = guard.mod.channelPluginsFor(profile, context)
    if (!Array.isArray(out) || out.some((item) => typeof item !== 'string')) {
      throw new Error(`${guard.pluginId} guard channelPluginsFor must return an array of plugin ids`)
    }
    for (const id of out) if (!ids.includes(id)) ids.push(id)
  }
  return ids
}

/**
 * Plugin ids whose legal-patch fragments apply on this channel, beyond `channel.plugins`.
 * @param {object} channel
 * @param {Parameters<typeof loadPluginsByRoot>[0]} input
 * @returns {string[]}
 */
export function pluginLegalPatchPluginIds(channel, input) {
  const { context } = prepare(input)
  /** @type {string[]} */
  const ids = []
  for (const guard of pluginGuards(prepare(input).roots)) {
    if (typeof guard.mod.legalPatchPluginIds !== 'function') continue
    const out = guard.mod.legalPatchPluginIds(channel, context)
    if (!Array.isArray(out) || out.some((item) => typeof item !== 'string')) {
      throw new Error(`${guard.pluginId} guard legalPatchPluginIds must return an array of plugin ids`)
    }
    for (const id of out) if (!ids.includes(id)) ids.push(id)
  }
  return ids
}

/**
 * Extra channel fields from shipping profiles, merged in guard order.
 * @param {object} profile
 * @param {Parameters<typeof loadPluginsByRoot>[0]} input
 * @returns {Record<string, unknown>}
 */
export function pluginChannelFromProfileExtras(profile, input) {
  const { roots, context } = prepare(input)
  /** @type {Record<string, unknown>} */
  let extras = {}
  for (const guard of pluginGuards(roots)) {
    if (typeof guard.mod.channelFromProfileExtras !== 'function') continue
    const out = guard.mod.channelFromProfileExtras(profile, context)
    if (!out || typeof out !== 'object' || Array.isArray(out)) {
      throw new Error(`${guard.pluginId} guard channelFromProfileExtras must return a plain object`)
    }
    extras = { ...extras, ...out }
  }
  return extras
}
