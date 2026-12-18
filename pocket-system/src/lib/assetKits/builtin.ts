import installed from './installed.json' with { type: 'json' }
/**
 * Builtin asset-kit catalog + module bodies.
 * Bodies are injected at build time via builtin-kit.generated.js
 * (see scripts/build-asset-kits.mjs).
 */
import { BUILTIN_ASSET_KIT as BUILTIN_ASSET_KIT_RAW } from './builtin-kit.generated.js'
import type { AssetKitCatalog } from './types.ts'

export interface BuiltinAssetKitPack {
  catalog: AssetKitCatalog
  /** module id → JS source */
  modules: Record<string, string>
}

const BUILTIN_ASSET_KIT = BUILTIN_ASSET_KIT_RAW as BuiltinAssetKitPack

BUILTIN_ASSET_KIT.catalog.modules.push(...installed)
export function isLocalCatalog(catalog: AssetKitCatalog) { return catalog === BUILTIN_ASSET_KIT.catalog }

let override: BuiltinAssetKitPack | null = null

export function getBuiltinAssetKitPack(): BuiltinAssetKitPack {
  return override ?? BUILTIN_ASSET_KIT
}

/** Test helper — inject catalog/modules without regenerating. */
export function setBuiltinAssetKitForTests(pack: BuiltinAssetKitPack): void {
  override = pack
}

export function resetBuiltinAssetKitForTests(): void {
  override = null
}
