import { BUNDLED_CHANNEL_PLUGINS, BUNDLED_UNIT_IDS } from './hostPluginBundleIds.assembled.ts'

/** True when this build's host index includes the unit. Dev and tests use the full index. */
export function hostUnitBundled(id: string): boolean {
  return BUNDLED_UNIT_IDS.includes(id)
}

/** True when this Android asset bundle includes the channel plugin. The full index includes every plugin. */
export function channelPluginBundled(pluginId: string): boolean {
  if (BUNDLED_CHANNEL_PLUGINS == null) return true
  return BUNDLED_CHANNEL_PLUGINS.includes(pluginId)
}

/** True when this build's host index lists the unit and the channel ships that plugin id. */
export function speechTtsBackendShipped(pluginId: string): boolean {
  return hostUnitBundled(pluginId) && channelPluginBundled(pluginId)
}
