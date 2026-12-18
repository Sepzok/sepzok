import { capabilityOn } from './query.ts'
import { PLUGIN_ROUTE_ROWS } from './pluginRouteRows.assembled.ts'

export type PluginRouteRow = {
  id: string
  capability: string
}

export function pluginRouteEnabled(id: string, _env?: ImportMetaEnv): boolean {
  const row = PLUGIN_ROUTE_ROWS.find((item) => item.id === id)
  if (!row) return false
  return capabilityOn(row.capability)
}
