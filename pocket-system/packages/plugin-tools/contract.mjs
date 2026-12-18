/**
 * Plugin and channel contract. Manifests on disk are the input.
 * Capability cells are derived from each channel's plugin list.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { channelFieldErrors } from './channel-fields.mjs'
import { assertStripAssetPrefix } from '../../scripts/lib/player-strip-prefixes.mjs'

export const API_VERSION = '1'
export const STORE_CHANNELS = new Set(['store', 'app_store', 'testflight'])
const PLUGIN_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

export function loadPlugins(dir) {
  /** @type {Map<string, any>} */
  const out = new Map()
  let names = []
  try {
    names = readdirSync(dir)
  } catch (err) {
    if (err && err.code === 'ENOENT') return out
    throw err
  }
  for (const name of names) {
    const pluginDir = join(dir, name)
    if (!statSync(pluginDir).isDirectory()) continue
    const manifestPath = join(pluginDir, 'plugin.json')
    if (!existsSync(manifestPath)) {
      if (existsSync(join(pluginDir, 'android', 'build.gradle.kts'))) continue
      throw new Error(`${pluginDir} has no plugin.json`)
    }
    const manifest = readJson(manifestPath)
    out.set(manifest.id, { ...manifest, dir: pluginDir })
  }
  return out
}

export function loadChannels(dir) {
  /** @type {any[]} */
  const out = []
  let names = []
  try {
    names = readdirSync(dir)
  } catch (err) {
    if (err && err.code === 'ENOENT') return out
    throw err
  }
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    out.push(readJson(join(dir, name)))
  }
  return out.sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * @param {any} plugin
 * @param {Map<string, any>} plugins
 * @returns {string[]}
 */
export function validatePlugin(plugin, plugins) {
  /** @type {string[]} */
  const errors = []
  if (!plugin || typeof plugin !== 'object') return ['plugin manifest missing']
  if (typeof plugin.id !== 'string' || !PLUGIN_ID_RE.test(plugin.id)) {
    errors.push(`${plugin.id || '(no id)'} id must be lowercase words separated by hyphens`)
  }
  if (plugin.apiVersion !== API_VERSION) {
    errors.push(`${plugin.id} apiVersion must be ${API_VERSION}`)
  }
  if (!Array.isArray(plugin.provides)) {
    errors.push(`${plugin.id} provides must be an array`)
  }
  for (const field of ['requires', 'requiresAny', 'conflicts', 'slots']) {
    if (plugin[field] != null && !Array.isArray(plugin[field])) {
      errors.push(`${plugin.id} ${field} must be an array`)
    }
  }
  if (plugin.distribution !== 'open' && plugin.distribution !== 'staging' && plugin.distribution !== 'commercial') {
    errors.push(`${plugin.id} distribution must be open, staging, or commercial`)
  }
  if (plugin.distribution === 'staging') {
    const block = plugin.staging
    if (!block || typeof block !== 'object' || Array.isArray(block)) {
      errors.push(`${plugin.id} staging distribution needs a staging object with reason and exit`)
    } else {
      if (typeof block.reason !== 'string' || block.reason.trim() === '') {
        errors.push(`${plugin.id} staging.reason must say why it is not public yet`)
      }
      if (typeof block.exit !== 'string' || block.exit.trim() === '') {
        errors.push(`${plugin.id} staging.exit must say the condition that moves it to the open tier`)
      }
    }
  } else if (plugin.staging != null) {
    errors.push(`${plugin.id} staging block is only valid when distribution is staging`)
  }
  if (plugin.status != null && plugin.status !== 'wip' && plugin.status !== 'active') {
    errors.push(`${plugin.id} status must be active or wip`)
  }
  if (plugin.delivery != null && !['compiled', 'bundled', 'download'].includes(plugin.delivery)) {
    errors.push(`${plugin.id} delivery invalid`)
  }
  if (plugin.delivery === 'download' && plugin.storeSafe !== false) {
    errors.push(`${plugin.id} download delivery must set storeSafe false`)
  }
  if (
    plugin.servesPlatform != null &&
    !['android', 'ios', 'macos', 'web'].includes(plugin.servesPlatform)
  ) {
    errors.push(`${plugin.id} servesPlatform must be android, ios, macos, or web`)
  }
  for (const id of [...(plugin.requires || []), ...(plugin.requiresAny || []), ...(plugin.conflicts || [])]) {
    if (!plugins.has(id)) errors.push(`${plugin.id} references unknown plugin ${id}`)
  }
  if (plugin.exclusive === true && plugin.stub !== true && !plugin.androidEntry) {
    errors.push(`${plugin.id} exclusive provider must ship an empty implementation (stub: true) until it has an android entry`)
  }
  if (plugin.androidEntry != null && !/^[A-Za-z_][A-Za-z0-9_.]*$/.test(plugin.androidEntry)) {
    errors.push(`${plugin.id} androidEntry must be a class name`)
  }
  if (plugin.playerAssets != null) {
    if (!Array.isArray(plugin.playerAssets) || plugin.playerAssets.some((p) => typeof p !== 'string')) {
      errors.push(`${plugin.id} playerAssets must be an array of strings`)
    } else {
      for (const prefix of plugin.playerAssets) {
        try {
          assertStripAssetPrefix(prefix)
        } catch (err) {
          errors.push(`${plugin.id} playerAssets: ${err instanceof Error ? err.message : String(err)}`)
        }
      }
    }
  }
  return errors
}

export function dependencyCycles(plugins) {
  /** @type {string[]} */
  const errors = []
  const visiting = new Set()
  const visited = new Set()
  function walk(id, stack) {
    if (visited.has(id)) return
    if (visiting.has(id)) {
      errors.push(`dependency cycle: ${[...stack, id].join(' -> ')}`)
      return
    }
    visiting.add(id)
    const plugin = plugins.get(id)
    for (const dep of plugin?.requires || []) walk(dep, [...stack, id])
    visiting.delete(id)
    visited.add(id)
  }
  for (const id of plugins.keys()) walk(id, [])
  return errors
}

/**
 * @param {any} plugin
 */
function pluginHasWebDirectory(plugin) {
  if (typeof plugin?.dir !== 'string') return false
  const dir = join(plugin.dir, 'web')
  return existsSync(dir) && statSync(dir).isDirectory()
}

/**
 * A listed plugin must declare the channel platform. Two shipping cases already
 * put the web half on a channel whose native sources are elsewhere:
 * a commercial channel listing a commercial plugin, and an Android channel
 * listing a plugin whose only native platform is macOS.
 * An open iOS or macOS channel does not get that pass.
 * @param {any} channel
 * @param {any} plugin
 */
function webHalfAlreadyShips(channel, plugin) {
  if (!pluginHasWebDirectory(plugin)) return false
  if (channel.distribution === 'commercial' && plugin.distribution === 'commercial') return true
  const declared = plugin.platforms
  return channel.platform === 'android'
    && Array.isArray(declared)
    && declared.length === 1
    && declared[0] === 'macos'
}

/**
 * @param {any} channel
 * @param {Map<string, any>} plugins
 * @returns {string[]}
 */
export function validateChannel(channel, plugins) {
  /** @type {string[]} */
  const errors = channelFieldErrors(channel)
  const selected = new Set(channel.plugins || [])
  if (selected.size !== (channel.plugins || []).length) {
    errors.push(`${channel.id} lists a plugin more than once`)
  }
  for (const id of selected) {
    const plugin = plugins.get(id)
    if (!plugin) {
      errors.push(`${channel.id} unknown plugin ${id}`)
      continue
    }
    if (plugin.status === 'wip') {
      errors.push(`${channel.id} includes unfinished plugin ${id}`)
    }
    if (channel.distribution === 'open' && plugin.distribution !== 'open') {
      errors.push(`${channel.id} open channel includes ${plugin.distribution} plugin ${id}`)
    }
    if (STORE_CHANNELS.has(channel.channel) && plugin.storeSafe === false) {
      errors.push(`${channel.id} store channel includes ${id}, which is not store-safe`)
    }
    if (typeof plugin.servesPlatform === 'string' && plugin.servesPlatform !== channel.platform) {
      errors.push(`${channel.id} includes ${id}, which serves ${plugin.servesPlatform}`)
    }
    if (
      (channel.platform === 'android' || channel.platform === 'ios' || channel.platform === 'macos') &&
      Object.prototype.hasOwnProperty.call(plugin, 'platforms') &&
      !webHalfAlreadyShips(channel, plugin)
    ) {
      const declared = plugin.platforms
      if (!Array.isArray(declared) || !declared.includes(channel.platform)) {
        errors.push(`${channel.id} includes ${id}, which does not declare ${channel.platform}`)
      }
    }
    for (const dep of plugin.requires || []) {
      if (!selected.has(dep)) errors.push(`${channel.id} ${id} requires ${dep}`)
    }
    if (Array.isArray(plugin.requiresAny) && plugin.requiresAny.length > 0) {
      if (!plugin.requiresAny.some((dep) => selected.has(dep))) {
        errors.push(`${channel.id} ${id} requires one of ${plugin.requiresAny.join(', ')}`)
      }
    }
    for (const other of plugin.conflicts || []) {
      if (!selected.has(other)) continue
      const residue = (channel.residues || []).some(
        (pair) => pair.includes(id) && pair.includes(other),
      )
      if (!residue) errors.push(`${channel.id} ${id} conflicts with ${other}`)
    }
  }
  for (const source of pluginSources(channel, plugins)) {
    if (source.allow !== true) {
      errors.push(`${channel.id} source host ${source.host} is outside the allow list`)
    }
  }
  return errors
}

function pluginSources(channel, plugins) {
  /** @type {{ host: string, allow: boolean }[]} */
  const out = []
  for (const id of channel.plugins || []) {
    const plugin = plugins.get(id)
    for (const source of plugin?.sources || []) {
      out.push(source)
    }
  }
  return out
}

/**
 * @param {any} channel
 * @param {Map<string, any>} plugins
 * @param {string[]} legacyIds
 */
export function deriveCapabilities(channel, plugins, legacyIds) {
  /** @type {Record<string, 'on' | 'off'>} */
  const caps = {}
  for (const id of legacyIds) caps[id] = 'off'
  /** @type {Record<string, 'on'>} */
  const extras = {}
  for (const id of channel.plugins || []) {
    const plugin = plugins.get(id)
    if (!plugin) continue
    for (const cap of plugin.provides || []) {
      if (Object.prototype.hasOwnProperty.call(caps, cap)) caps[cap] = 'on'
      else extras[cap] = 'on'
    }
  }
  return { caps, extras }
}

/**
 * @param {{ profiles: any[], capabilityIds: string[] }} catalog
 * @param {any[]} channels
 * @param {Map<string, any>} plugins
 * @param {{ profiles?: Record<string, Record<string, { legacy: string, plugins: string }>>, capabilitiesNotInLegacyMatrix?: string[] }} expected
 */
export function reconcile(catalog, channels, plugins, expected) {
  /** @type {string[]} */
  const errors = []
  const byId = new Map(channels.map((channel) => [channel.id, channel]))
  for (const profile of catalog.profiles) {
    if (profile.tier === 'dev') continue
    const channel = byId.get(profile.id)
    if (!channel) {
      errors.push(`missing channel manifest ${profile.id}`)
      continue
    }
    if (channel.applicationId !== profile.applicationId) {
      errors.push(`${profile.id} applicationId ${channel.applicationId} != ${profile.applicationId}`)
    }
    if ((channel.versionSuffix || '') !== (profile.versionSuffix || '')) {
      errors.push(`${profile.id} versionSuffix ${channel.versionSuffix} != ${profile.versionSuffix}`)
    }
    const { caps, extras } = deriveCapabilities(channel, plugins, catalog.capabilityIds)
    const allowed = expected.profiles?.[profile.id] || {}
    for (const cap of catalog.capabilityIds) {
      const legacy = profile.capabilities[cap]
      const derived = caps[cap]
      const row = allowed[cap]
      if (row) {
        if (row.legacy !== legacy || row.plugins !== derived) {
          errors.push(
            `${profile.id} ${cap} expected legacy ${row.legacy} / plugins ${row.plugins}, got ${legacy} / ${derived}`,
          )
        }
        continue
      }
      if (legacy !== derived) {
        errors.push(`${profile.id} ${cap} legacy ${legacy} != plugins ${derived}`)
      }
    }
    for (const cap of Object.keys(allowed)) {
      if (!catalog.capabilityIds.includes(cap)) {
        errors.push(`${profile.id} expected diff names unknown capability ${cap}`)
      }
    }
    const extraIds = Object.keys(extras).sort()
    const allowedExtras = [...(expected.capabilitiesNotInLegacyMatrix || [])].sort()
    for (const cap of extraIds) {
      if (!allowedExtras.includes(cap)) {
        errors.push(`${profile.id} provides ${cap}, which is not in the legacy matrix or the addition list`)
      }
    }
  }
  for (const channel of channels) {
    if (catalog.profiles.some((profile) => profile.id === channel.id)) continue
    // Open web has no legacy profile. The experimental channel stays on the assembled index.
    if (channel.platform === 'web' && channel.region === 'oss-x' && channel.distribution === 'open') continue
    errors.push(`channel ${channel.id} is not a legacy profile`)
  }
  return errors
}
