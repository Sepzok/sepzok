import type { SettingsPage } from '../settingsNav.ts'
import type { HostPluginCatalogMeta, HostPluginManageMode } from './hostPluginMeta.ts'
import { ONDEVICE_ENGINES } from './ondeviceEngines.generated.ts'

const MANAGE_MODES = new Set<HostPluginManageMode>(['core', 'conditional', 'toggle', 'selection'])

function manageMode(value: string): HostPluginManageMode {
  if (!MANAGE_MODES.has(value as HostPluginManageMode)) {
    throw new Error(`on-device engine catalog manageMode ${value} is invalid`)
  }
  return value as HostPluginManageMode
}

/** Settings rows for engine plugins. Ids come from the generated engine table. */
export function ondeviceEngineCatalogEntries(): Record<string, HostPluginCatalogMeta> {
  const out: Record<string, HostPluginCatalogMeta> = {}
  for (const engine of ONDEVICE_ENGINES) {
    const catalog = engine.catalog
    if (!catalog) continue
    const page = catalog.settingsPage as SettingsPage
    if (engine.kernelFacadeId) {
      out[engine.kernelFacadeId] = {
        groupId: catalog.groupId,
        groupOrder: catalog.groupOrder,
        order: catalog.facadeOrder,
        manageMode: 'core',
        settingsPage: page,
        tier: 'primary',
      }
    }
    const parentId = catalog.parentId || engine.kernelFacadeId
    out[engine.slotBackendId] = {
      groupId: catalog.groupId,
      groupOrder: catalog.groupOrder,
      order: catalog.order,
      ...(parentId ? { parentId, dependsOn: [parentId] } : {}),
      manageMode: manageMode(catalog.manageMode),
      settingsPage: page,
      tier: 'primary',
    }
  }
  return out
}
