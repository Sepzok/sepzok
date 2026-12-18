import type { HostPluginCatalogMeta } from './hostPluginMeta.ts'

const PLUGIN_CATALOG: Record<string, HostPluginCatalogMeta> = {}

export function registerPluginCatalogMeta(
  id: string,
  meta: HostPluginCatalogMeta,
): void {
  const prev = PLUGIN_CATALOG[id]
  if (prev && JSON.stringify(prev) !== JSON.stringify(meta)) {
    throw new Error(`plugin catalog metadata conflict for ${id}`)
  }
  PLUGIN_CATALOG[id] = meta
}

export function getPluginCatalogMeta(id: string): HostPluginCatalogMeta | undefined {
  return PLUGIN_CATALOG[id]
}

export function resetPluginCatalogRegistryForTests(): void {
  for (const key of Object.keys(PLUGIN_CATALOG)) delete PLUGIN_CATALOG[key]
}