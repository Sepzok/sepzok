/**
 * Open plugin catalog helpers. Plugin manifests (`plugins/<id>/plugin.json`,
 * optional `api.json`) are the only source; this module reads them through
 * plugin-roots.mjs and derives the capability and distribution views.
 * `bootstrap.mjs` regenerates the derived files from those manifests.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { defaultGuardRoots, pluginChannelFromProfileExtras, pluginChannelPlugins } from './plugin-guards.mjs'
import { loadCommercialCatalog } from './assembly-root.mjs'
import { readJson } from './contract.mjs'
import { loadAllPlugins, loadChannelsByRoot, loadPluginsByRoot, pluginDirs, pluginRoots } from './plugin-roots.mjs'

export const WIP_CAPABILITIES = ['module.voxel', 'module.quoin', 'module.play']

/** Host units whose kernel file exists but no shipping build includes. They map to null and never ship. */
export const WIP_HOST_UNITS = ['module-voxel']

const MODEL_FAMILIES = [
  'ondevice-model-qwen35',
  'ondevice-model-gemma3n-vl',
  'ondevice-model-smollm',
  'ondevice-model-minicpm5',
  'ondevice-model-needle2',
]

const BYOK_COMPANIONS = [
  'ai-protocol-openai',
  'ai-protocol-anthropic',
  'ai-preset-anthropic',
  'ai-preset-deepseek',
  'ai-preset-openai',
]

/** Android pluginCall ids for host device capabilities. Values are the plugin ids. */
export const ANDROID_HOST_CALL_IDS = {
  device: 'device-bridge',
  motion: 'motion-bridge',
  orientation: 'orientation-bridge',
  speech: 'speech-capture',
  sensor: 'capture-consent',
  appVersion: 'shell-version',
}

function assertPluginIds(ids, label) {
  for (const id of ids) {
    if (!id) continue
    if (!knownPluginIds().has(id)) throw new Error(`${label} ${id} is not a plugin`)
  }
}

/** Every plugin on disk, sorted by id. Each row carries its api.json (when present) as `api`. */
export function allPlugins(input) {
  return [...loadAllPlugins(input).values()]
    .map(withApi)
    .sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * Open-distribution plugins from this repository that some channel in this
 * repository or the assembly repository installs. Generated files that are
 * committed in this repository cover exactly these plugins. Plugins in external
 * roots and plugins no channel installs (scaffold examples) are outside them.
 */
export function committedOpenPlugins(input) {
  const installed = new Set()
  for (const row of loadChannelsByRoot(input)) {
    if (row.role === 'external') continue
    for (const channel of row.channels) for (const id of channel.plugins || []) installed.add(id)
  }
  const out = []
  for (const row of loadPluginsByRoot(input)) {
    if (row.role !== 'open') continue
    for (const plugin of row.plugins.values()) {
      if (plugin.distribution === 'open' && installed.has(plugin.id)) out.push(withApi(plugin))
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id))
}

function withApi(manifest) {
  const row = { ...manifest }
  const apiPath = join(manifest.dir, 'api.json')
  if (existsSync(apiPath)) row.api = readJson(apiPath)
  return row
}

function knownPluginIds() {
  return new Set(
    loadAllPlugins({ assemblyRoot: null, includeExternal: false }).keys(),
  )
}

/**
 * Channel platform a plugin serves.
 * `servesPlatform` is the declaration used before native sources exist.
 * A single `platforms` entry is the same fact once those sources ship.
 * @param {any} plugin
 * @returns {string | null}
 */
export function servedPlatform(plugin) {
  if (typeof plugin?.servesPlatform === 'string' && plugin.servesPlatform) return plugin.servesPlatform
  if (Array.isArray(plugin?.platforms) && plugin.platforms.length === 1) return plugin.platforms[0]
  return null
}

/**
 * Several plugins may provide one capability when each serves a different
 * platform and each lists the others in `conflicts`. They never install together.
 * @param {any[]} plugins
 */
export function isExclusivePlatformSplit(plugins) {
  if (!Array.isArray(plugins) || plugins.length < 2) return false
  /** @type {Set<string>} */
  const seen = new Set()
  for (const plugin of plugins) {
    const platform = servedPlatform(plugin)
    if (!platform || seen.has(platform)) return false
    seen.add(platform)
    for (const other of plugins) {
      if (other === plugin || other.id === plugin.id) continue
      if (!(plugin.conflicts || []).includes(other.id)) return false
    }
  }
  return true
}

/**
 * Capability id -> the only plugin id.
 * A platform split is omitted here; callers pick the plugin with `pluginForCapability`.
 * @param {Parameters<typeof allPlugins>[0]} [input]
 * @returns {Record<string, string>}
 */
export function capabilityPluginMap(input) {
  /** @type {Map<string, any[]>} */
  const grouped = new Map()
  for (const plugin of allPlugins(input)) {
    for (const cap of plugin.provides || []) {
      const list = grouped.get(cap) || []
      list.push(plugin)
      grouped.set(cap, list)
    }
  }
  /** @type {Record<string, string>} */
  const map = {}
  for (const [cap, list] of grouped) {
    if (list.length === 1) {
      map[cap] = list[0].id
      continue
    }
    if (!isExclusivePlatformSplit(list)) {
      throw new Error(
        `capability ${cap} is provided by both ${list.map((plugin) => plugin.id).join(' and ')}`,
      )
    }
  }
  return map
}

/**
 * Plugin that provides `cap` on `platform`.
 * One provider wins on every platform. A platform split returns the plugin that serves `platform`.
 * @param {string} cap
 * @param {string} platform
 * @param {Parameters<typeof allPlugins>[0]} [input]
 * @returns {string | null}
 */
export function pluginForCapability(cap, platform, input) {
  const providers = allPlugins(input).filter((plugin) => (plugin.provides || []).includes(cap))
  if (providers.length === 1) return providers[0].id
  const match = providers.filter((plugin) => servedPlatform(plugin) === platform)
  if (match.length === 1) return match[0].id
  return null
}

assertPluginIds(Object.values(ANDROID_HOST_CALL_IDS), 'android pluginCall id')

/** Source of src/lib/androidHostPlugins.generated.ts. Mention scan skips *.generated.*. */
export function androidHostPluginModuleSource() {
  const body = Object.entries(ANDROID_HOST_CALL_IDS)
    .map(([key, id]) => `  ${key}: '${id}',`)
    .join('\n')
  return [
    '/* Generated by packages/plugin-tools/write-android-modules.mjs. Do not edit. */',
    'export const androidHostPluginIds = {',
    body,
    '} as const',
    '',
  ].join('\n')
}

/**
 * @param {any} profile
 * @returns {string[]}
 */
export function pluginsForProfile(profile) {
  /** @type {string[]} */
  const ids = []
  const capMap = capabilityPluginMap()
  for (const [cap, state] of Object.entries(profile.capabilities)) {
    if (state !== 'on') continue
    if (WIP_CAPABILITIES.includes(cap)) continue
    const id = capMap[cap] || pluginForCapability(cap, profile.platform)
    if (!id) throw new Error(`${profile.id} has no plugin for ${cap}`)
    if (!ids.includes(id)) ids.push(id)
  }
  if (ids.includes('ai-access-byok')) {
    for (const id of BYOK_COMPANIONS) if (!ids.includes(id)) ids.push(id)
  }
  if (ids.some((id) => id.startsWith('ondevice-engine-'))) {
    for (const id of ['ai-access-ondevice', ...MODEL_FAMILIES]) {
      if (!ids.includes(id)) ids.push(id)
    }
  }
  if (profile.platform === 'android' && profile.tier !== 'player') {
    // speech-capture is optional: channel manifests opt in (intl / oss). Mainland CN
    // product channels omit it so Settings → Speech and models stays hidden.
    for (const [callId, pluginId] of Object.entries(ANDROID_HOST_CALL_IDS)) {
      if (callId === 'speech' && profile.region === 'cn') continue
      if (!ids.includes(pluginId)) ids.push(pluginId)
    }
    if (!ids.includes('host-permissions')) ids.push('host-permissions')
  }
  const openRegion = profile.region === 'oss' || profile.region === 'oss-x'
  const productChannel = !openRegion && profile.tier !== 'player'
  const commercial = loadCommercialCatalog()
  if (productChannel) {
    if (!commercial) throw new Error(`${profile.id} needs SEPZOK_ASSEMBLY_ROOT`)
    const account = commercial.productAccountByRegion?.[profile.region]
    if (!account) throw new Error(`${profile.id} has no account plugin for ${profile.region}`)
    ids.push(account)
    for (const id of commercial.productExtraPlugins || []) {
      if (!ids.includes(id)) ids.push(id)
    }
  }
  for (const id of pluginChannelPlugins(profile, defaultGuardRoots())) {
    if (!ids.includes(id)) ids.push(id)
  }
  for (const id of commercial?.pluginsByProfile?.[profile.id] || []) {
    if (!ids.includes(id)) ids.push(id)
  }
  if (!ids.includes('host-chrome')) ids.push('host-chrome')
  if (profile.tier !== 'player') {
    for (const id of [
      'agent-companion',
      'harness-official',
      'studio-agent',
      'studio-harness',
    ]) {
      if (!ids.includes(id)) ids.push(id)
    }
  }
  if (
    (profile.region === 'cn' || profile.region === 'intl') &&
    !ids.includes('cloud-api')
  ) {
    ids.push('cloud-api')
  }
  if (
    (profile.region === 'oss' || profile.region === 'oss-x') &&
    profile.tier !== 'player' &&
    !ids.includes('cloud-api')
  ) {
    ids.push('cloud-api')
  }
  return ids.sort()
}

function channelResidues() {
  return loadCommercialCatalog()?.channelResidues || {}
}

export function channelFromProfile(profile) {
  const channel = {
    id: profile.id,
    platform: profile.platform,
    region: profile.region,
    tier: profile.tier,
    channel: profile.channel,
    applicationId: profile.applicationId,
    versionSuffix: profile.versionSuffix || '',
    distribution: profile.region === 'oss' || profile.region === 'oss-x' ? 'open' : 'commercial',
    plugins: pluginsForProfile(profile),
  }
  const residues = channelResidues()
  if (residues[profile.id]) channel.residues = residues[profile.id]
  const roots = defaultGuardRoots()
  Object.assign(channel, pluginChannelFromProfileExtras(profile, roots))
  return channel
}

export const EXPECTED_DIFFS = {
  capabilitiesNotInLegacyMatrix: [],
  additions: ['example.ping'],
  profiles: {},
}

const SKIPPED_DIR_NAMES = new Set(['node_modules', 'generated', 'dist'])
const KERNEL_UNIT_DIR = 'src/lib/capability/kernel-host-units'
const HOST_UNIT_ORDER_FILE = 'src/lib/capability/hostPlugins.order.json'

/** `.ts` host unit files directly in `dir` (test files excluded). Missing dir gives []. */
function unitFileNames(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts'))
    .map((entry) => join(dir, entry.name))
    .sort()
}

/** Plugin directory names under one `plugins/` directory. */
function pluginFolderNames(pluginsDir) {
  return readdirSync(pluginsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !SKIPPED_DIR_NAMES.has(entry.name))
    .map((entry) => entry.name)
    .sort()
}

/** The open checkout's order file: pins keep their curated order; every other discovered unit appends. Missing file gives []. */
function readUnitOrderPin(openRoot) {
  const path = join(openRoot, HOST_UNIT_ORDER_FILE)
  if (!existsSync(path)) return []
  const list = JSON.parse(readFileSync(path, 'utf8'))
  if (!Array.isArray(list) || list.some((id) => typeof id !== 'string')) {
    throw new Error(`${path} must be an array of host unit ids`)
  }
  return list
}

/** Pinned ids first (in pin order), then the rest by id. */
function pinnedSort(ids, pin) {
  const rank = new Map(pin.map((id, index) => [id, index]))
  const at = (id) => (rank.has(id) ? rank.get(id) : pin.length)
  return [...new Set(ids)].sort((a, b) => at(a) - at(b) || a.localeCompare(b))
}

/**
 * Where every host unit file lives, derived from the disk.
 * - `src/lib/capability/kernel-host-units/<unit>.ts` is a kernel unit (no owner plugin).
 * - `plugins/<pid>/web/host-units/<unit>.ts` belongs to plugin `<pid>`, in any plugin root.
 * - A plugin's `enablesHostUnits` names units it also runs; those units gain that owner.
 * - `WIP_HOST_UNITS` are unfinished: they never ship and have no owner in the map.
 * A unit file found in two places throws, and so does an enablesHostUnits name with no file.
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 * @returns {{ kernel: string[], owners: Record<string, string[]>, unfinished: string[] }}
 */
export function hostUnitIndex(input = {}) {
  const rows = pluginRoots(input)
  const open = rows.find((row) => row.role === 'open')
  /** @type {Map<string, string>} */
  const files = new Map()
  const claim = (unit, file) => {
    const prior = files.get(unit)
    if (prior) throw new Error(`host unit ${unit} is declared in two places: ${prior} and ${file}`)
    files.set(unit, file)
  }
  const kernelFiles = unitFileNames(join(open.path, KERNEL_UNIT_DIR))
  for (const file of kernelFiles) claim(basename(file, '.ts'), file)
  const kernelUnits = kernelFiles.map((file) => basename(file, '.ts'))
  /** @type {Map<string, Set<string>>} */
  const ownerSets = new Map()
  const own = (unit, pluginId) => {
    if (!ownerSets.has(unit)) ownerSets.set(unit, new Set())
    ownerSets.get(unit).add(pluginId)
  }
  for (const pluginsDir of pluginDirs(input)) {
    for (const pluginId of pluginFolderNames(pluginsDir)) {
      for (const file of unitFileNames(join(pluginsDir, pluginId, 'web/host-units'))) {
        const unit = basename(file, '.ts')
        claim(unit, file)
        own(unit, pluginId)
      }
    }
  }
  const kernelSet = new Set(kernelUnits)
  for (const [pluginId, plugin] of loadAllPlugins(input)) {
    const named = plugin.enablesHostUnits ?? []
    if (!Array.isArray(named) || named.some((unit) => typeof unit !== 'string')) {
      throw new Error(`${pluginId} enablesHostUnits must be an array of unit ids`)
    }
    for (const unit of named) {
      if (!files.has(unit)) throw new Error(`${pluginId} enablesHostUnits names ${unit}, which has no host unit file`)
      if (kernelSet.has(unit)) throw new Error(`${pluginId} enablesHostUnits names kernel unit ${unit}`)
      own(unit, pluginId)
    }
  }
  // A WIP id with no file in these roots is simply not present, so only present ones are reported.
  const unfinished = WIP_HOST_UNITS.filter((unit) => files.has(unit))
  const wip = new Set(WIP_HOST_UNITS)
  const pin = readUnitOrderPin(open.path)
  /** @type {Record<string, string[]>} */
  const owners = {}
  for (const unit of [...ownerSets.keys()].sort()) owners[unit] = [...ownerSets.get(unit)].sort()
  return {
    kernel: pinnedSort(kernelUnits.filter((unit) => !wip.has(unit)), pin),
    owners,
    unfinished,
  }
}

/**
 * Host unit id -> distribution plugin id. One owner gives a string, several give a sorted array,
 * unfinished units give null. Kernel units are absent. Keys follow the order pin, then id.
 * @param {Parameters<typeof pluginRoots>[0]} [input]
 * @returns {Record<string, string | string[] | null>}
 */
export function hostPluginMap(input = {}) {
  const index = hostUnitIndex(input)
  const open = pluginRoots(input).find((row) => row.role === 'open')
  const units = pinnedSort(
    [...Object.keys(index.owners), ...index.unfinished],
    readUnitOrderPin(open.path),
  )
  /** @type {Record<string, string | string[] | null>} */
  const out = {}
  for (const unit of units) {
    if (index.unfinished.includes(unit)) {
      out[unit] = null
      continue
    }
    const ids = index.owners[unit]
    out[unit] = ids.length === 1 ? ids[0] : ids
  }
  return out
}

export const ANDROID_SOURCE_SET_MAP = {}

export const ANDROID_SOURCE_SET_CHANNEL = {
  fullCn: 'android-cn-sideload',
  ossShare: 'android-oss-x-sideload',
}
