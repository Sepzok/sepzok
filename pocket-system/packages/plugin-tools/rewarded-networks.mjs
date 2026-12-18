/**
 * Ad network ids come from installed plugin manifests. The open module stays empty.
 */
import { join } from 'node:path'
import { loadCommercialCatalog } from './assembly-root.mjs'
import { loadPlugins } from './contract.mjs'

const NETWORK_PREFIX = 'ads-network-'
const NETWORK_SLOT = 'ads.network'

/**
 * @param {Array<{ id?: string, slots?: string[] }>} plugins
 */
export function networkIdsFromPlugins(plugins) {
  const ids = []
  for (const plugin of plugins) {
    const id = plugin?.id
    if (typeof id !== 'string' || !id.startsWith(NETWORK_PREFIX)) continue
    if (!(plugin.slots || []).includes(NETWORK_SLOT)) continue
    ids.push(id.slice(NETWORK_PREFIX.length))
  }
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b))
}

/**
 * @param {string} adsPluginId
 * @param {string[]} networkIds
 */
export function renderRewardedPluginModule(adsPluginId, networkIds) {
  const list = networkIds.map((id) => `'${id}'`).join(', ')
  return [
    '/** Installed ads plugin. Network ids are the suffix of each ads.network plugin id. */',
    `export const rewardedPluginId = '${adsPluginId}'`,
    `export const rewardedNetworkIds = [${list}] as const`,
    '',
  ].join('\n')
}

/**
 * @param {(path: string, text: string) => void} writeText
 * @param {string | null} assemblyRoot
 */
export function syncRewardedPluginModule(writeText, assemblyRoot) {
  if (!assemblyRoot) return
  const commercial = loadCommercialCatalog(assemblyRoot)
  const adsPluginId = commercial?.adsPluginId
  if (typeof adsPluginId !== 'string' || !adsPluginId) {
    throw new Error('commercial catalog adsPluginId is required')
  }
  const plugins = [...loadPlugins(join(assemblyRoot, 'plugins')).values()]
  writeText(
    join(assemblyRoot, 'generated', 'commercial', 'rewardedPluginId.ts'),
    renderRewardedPluginModule(adsPluginId, networkIdsFromPlugins(plugins)),
  )
}
