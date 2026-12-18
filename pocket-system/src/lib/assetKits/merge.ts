import { ALL_MODULE_IDS } from './types.ts'
import type { AssetKitCatalog, AssetKitModuleMeta } from './types.ts'

/**
 * Merge builtin catalog with remote overlay.
 * Remote wins on matching id (cloud upgrade); builtin-only modules remain.
 * Never drops builtin-core modules — remote may upgrade sha/body metadata only.
 */
export function mergeAssetKitCatalogs(
  builtin: AssetKitCatalog,
  remote: AssetKitCatalog | null,
): AssetKitCatalog {
  if (!remote) return builtin

  const map = new Map<string, AssetKitModuleMeta>()
  for (const m of builtin.modules) map.set(m.id, { ...m })
  for (const m of remote.modules) {
    // A cached catalog from a different edition must not restore removed packs.
    if (/^(?:cc0|font)-/.test(m.id) && !(ALL_MODULE_IDS as readonly string[]).includes(m.id)) continue
    const prev = map.get(m.id)
    map.set(m.id, {
      ...m,
      // Builtin body is a SPA property. Remote may upgrade sha/title, not the flag.
      builtin: prev ? prev.builtin : m.builtin,
    })
  }

  return {
    format: builtin.format,
    version: builtin.version,
    packVersion: remote.packVersion,
    minAppVersion: remote.minAppVersion || builtin.minAppVersion,
    modules: [...map.values()],
  }
}

export function getModuleMeta(
  catalog: AssetKitCatalog,
  id: string,
): AssetKitModuleMeta {
  const key = id.trim()
  const hit = catalog.modules.find((m) => m.id === key)
  if (!hit) {
    const known = catalog.modules.map((m) => m.id).join(', ')
    throw new Error(`未知 asset-kit 模块：${id}。可用：${known}`)
  }
  return hit
}
