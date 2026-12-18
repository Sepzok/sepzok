/**
 * Open channel surface. Vite injects one capability map and one config object.
 * The map is computed from channels/*.json and the open plugin catalog.
 * Commercial profiles are applied by channel-surface-matrix.mjs when an assembly root is present.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from '../../packages/plugin-tools/assembly-root.mjs'
import { loadCommercialExtension } from '../../packages/plugin-tools/commercial-extension.mjs'
import { channelSurface } from '../../packages/plugin-tools/channel-fields.mjs'
import { WIP_CAPABILITIES } from '../../packages/plugin-tools/catalog.mjs'
import { loadAllChannels, loadAllPlugins, loadChannelsByRoot } from '../../packages/plugin-tools/plugin-roots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '../..')

const STORE_CHANNELS = new Set(['store', 'app_store'])
const NATIVE_MODES = new Set(['ios', 'macos', 'android', 'android-player'])
const COMMERCIAL_MODES = new Set(['commercial', 'commercial-cn', 'commercial-global'])
export const OPEN_DEV_CHANNEL = 'android-oss-release'

const HOST_BUNDLE_KINDS = new Set(['full', 'player', 'ios', 'macos', 'web'])

/**
 * Open channel files name the host bundle. The web experimental channel keeps the assembled index.
 * A channel from an external root is its own host bundle, named by the channel id.
 */
export function openHostBundleId(channelId, rootDir = ROOT, assemblyRoot = resolveAssemblyRoot(rootDir)) {
  const channel = readOpenChannels(rootDir, assemblyRoot).find((row) => row.id === channelId)
  if (!channel || channel.platform === 'web') return ''
  if (isExternalChannel(channelId, rootDir)) return channelId
  const kind =
    channel.tier === 'player' ? 'player' : channel.platform === 'android' ? 'full' : channel.platform
  if (!HOST_BUNDLE_KINDS.has(kind)) return ''
  return `${kind}-${channel.region}`
}

export function emptyChannelConfig() {
  return {
    channelId: '',
    legalPack: 'zh-CN',
    localeFallback: 'zh-CN',
    localeGate: 'off',
    editionLabel: '',
    restrictWebTier: false,
    allowEnginePlugins: true,
    publicSiteOrigin: '',
    legalPaths: {},
    updateChannel: '',
    retiredUpdateChannels: [],
    previewUpdatePrefix: '',
    legacyUpdateHost: '',
    updateHosts: [],
    desktopDownloadUrl: '',
    officialShelf: {
      primary: { tcbEnvId: '', apiBase: '', hostingBase: '' },
      legacy: { tcbEnvId: '', apiBase: '', hostingBase: '' },
      hostSuffixes: [],
    },
  }
}

export function loadDefaultSite(rootDir = ROOT) {
  return JSON.parse(readFileSync(join(rootDir, 'channel-site.json'), 'utf8'))
}

export function hostnameOf(base) {
  try {
    return new URL(base).hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function siteMirrorHosts(origin) {
  const host = hostnameOf(origin)
  if (!host) return []
  if (host.startsWith('www.')) {
    const apex = host.slice('www.'.length)
    return apex ? [host, apex] : [host]
  }
  return [host, `www.${host}`]
}

export function readOpenChannels(rootDir = ROOT, assemblyRoot = resolveAssemblyRoot(rootDir)) {
  return loadAllChannels({ openRoot: rootDir, assemblyRoot: assemblyRoot ?? null, includeCommercialExternal: false }).filter(
    (channel) => channel.distribution === 'open',
  )
}

/** True when the channel file lives in an external root (not this checkout, not the assembly). */
export function isExternalChannel(channelId, rootDir = ROOT) {
  return loadChannelsByRoot({ openRoot: rootDir, assemblyRoot: null, includeCommercialExternal: false }).some(
    (row) => row.role === 'external' && row.channels.some((channel) => channel.id === channelId),
  )
}

export function openPlugins(rootDir = ROOT) {
  return loadAllPlugins({ openRoot: rootDir, assemblyRoot: null, includeCommercialExternal: false })
}

/**
 * Capability cells for one open channel.
 * The universe is every capability provided by `plugins` plus the unfinished modules (always off).
 * A listed plugin's provides are on. Every other cell is off.
 * A channel may keep a `capabilities` field as a recorded snapshot: each entry must match the derived cell,
 * and every derived-on cell must appear in it. home.dockVoice is copied from the manifest.
 * @param {any} channel
 * @param {Map<string, any>} plugins
 */
export function capabilityTableForChannel(channel, plugins) {
  if (!channel || channel.distribution !== 'open') {
    throw new Error(`open channel surface needs an open channel, got ${channel?.id || 'nothing'}`)
  }
  if (!Array.isArray(channel.plugins)) throw new Error(`${channel.id} plugins must be an array`)
  const provided = new Set()
  for (const id of channel.plugins) {
    const plugin = plugins.get(id)
    if (plugin?.distribution !== 'open') throw new Error(`${channel.id} lists ${id}, which is not an open plugin`)
    for (const cap of plugin.provides || []) provided.add(cap)
  }
  const universe = new Set(WIP_CAPABILITIES)
  for (const plugin of plugins.values()) {
    for (const cap of plugin.provides || []) universe.add(cap)
  }
  // A recorded snapshot may name capabilities no plugin provides; they stay in the table as off cells.
  if (channel.capabilities && typeof channel.capabilities === 'object' && !Array.isArray(channel.capabilities)) {
    for (const cap of Object.keys(channel.capabilities)) universe.add(cap)
  }
  /** @type {Record<string, string>} */
  const table = {}
  for (const cap of universe) {
    table[cap] = provided.has(cap) ? 'on' : 'off'
  }
  const snapshot = channel.capabilities
  if (snapshot !== undefined) {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      throw new Error(`${channel.id} capabilities snapshot must be an object`)
    }
    for (const [cap, state] of Object.entries(snapshot)) {
      const derived = table[cap] ?? 'off'
      if (derived !== state) {
        throw new Error(`${channel.id} ${cap} is ${state} in the channel file and ${derived} from the open plugin catalog`)
      }
    }
    for (const cap of provided) {
      if (!Object.prototype.hasOwnProperty.call(snapshot, cap)) {
        throw new Error(`${channel.id} capabilities snapshot has no entry for ${cap}`)
      }
    }
  }
  const surface = channelSurface(channel)
  table['home.dockVoice'] = surface.homeDockVoice
  return table
}

export function configForOpenChannel(channel, rootDir = ROOT) {
  const site = loadDefaultSite(rootDir)
  const store = channel.platform === 'android' && STORE_CHANNELS.has(channel.channel)
  const hosts = siteMirrorHosts(site.publicSiteOrigin)
  const surface = channelSurface(channel)
  return {
    ...emptyChannelConfig(),
    channelId: channel.id,
    legalPack: channel.legalPack || '',
    localeFallback: surface.localeFallback,
    localeGate: surface.localeGate,
    desktopDownloadUrl: surface.desktopDownloadUrl,
    editionLabel: channel.tier === 'player' ? 'player' : '',
    restrictWebTier: store,
    allowEnginePlugins: !store,
    publicSiteOrigin: site.publicSiteOrigin || '',
    legalPaths: { ...(site.legalPaths || {}) },
    updateChannel: typeof channel.updatePrefix === 'string' ? channel.updatePrefix : '',
    updateHosts: hosts,
    legacyUpdateHost: hosts[1] || '',
  }
}

export function surfaceForOpenChannel(channel, plugins, rootDir = ROOT) {
  const declared = channelSurface(channel)
  return {
    capabilities: capabilityTableForChannel(channel, plugins),
    config: configForOpenChannel(channel, rootDir),
    cloud: {
      cloudRegion: declared.cloudRegion,
      cloudProvider: declared.cloudProvider,
      preferOfficial: declared.preferOfficial,
    },
  }
}

export function openChannelById(id, rootDir = ROOT, assemblyRoot = resolveAssemblyRoot(rootDir)) {
  const channel = readOpenChannels(rootDir, assemblyRoot).find((row) => row.id === id)
  if (!channel) throw new Error(`open channel ${id} is not in the channel roots`)
  return channel
}

export function loadOpenBuildSurface({
  rootDir = ROOT,
  mode = 'development',
  env = process.env,
  kernelBoot = false,
  assemblyRoot = resolveAssemblyRoot(rootDir),
} = {}) {
  if (kernelBoot || env.VITE_KERNEL_BOOT === '1') {
    return {
      bundleId: 'kernel',
      capabilities: {},
      config: emptyChannelConfig(),
      cloud: null,
    }
  }
  if (COMMERCIAL_MODES.has(mode)) {
    throw new Error(`commercial channel bake needs an assembly root (${mode})`)
  }
  const explicit = env.VITE_CHANNEL_ID?.trim() || ''
  if (NATIVE_MODES.has(mode) && !explicit) {
    throw new Error(`${mode} 构建必须设置 VITE_CHANNEL_ID`)
  }
  const channelId = explicit || OPEN_DEV_CHANNEL
  const plugins = openPlugins(rootDir)
  const channel = openChannelById(channelId, rootDir, assemblyRoot)
  const surface = surfaceForOpenChannel(channel, plugins, rootDir)
  return {
    bundleId: explicit ? openHostBundleId(channelId, rootDir, assemblyRoot) : '',
    capabilities: surface.capabilities,
    config: surface.config,
    cloud: surface.cloud,
  }
}

export async function loadBuildSurface(opts = {}) {
  const rootDir = opts.rootDir || ROOT
  const env = opts.env ?? process.env
  const explicit = env.VITE_CHANNEL_ID?.trim()
  // Only channels owned by the community checkout or its open extensions bypass
  // the matrix. Maintainer previews live in the assembly and still use it.
  if (explicit && !opts.kernelBoot && env.VITE_KERNEL_BOOT !== '1' &&
      readOpenChannels(rootDir, null).some((row) => row.id === explicit)) {
    return { ...loadOpenBuildSurface({ ...opts, rootDir, assemblyRoot: null }), community: true }
  }
  const assembly = opts.assemblyRoot !== undefined ? opts.assemblyRoot : resolveAssemblyRoot(rootDir)
  if (assembly) {
    const matrixLocal = new URL('./channel-surface-matrix.mjs', import.meta.url)
    const matrix = existsSync(fileURLToPath(matrixLocal))
      ? await import(/* @vite-ignore */ new URL('./channel-surface-matrix.mjs', import.meta.url).href)
      : await loadCommercialExtension('scripts/lib/channel-surface-matrix.mjs')
    return matrix.loadMatrixBuildSurface({ ...opts, rootDir, assemblyRoot: assembly })
  }
  return loadOpenBuildSurface({ ...opts, rootDir, assemblyRoot: assembly })
}
