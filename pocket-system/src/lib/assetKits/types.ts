/** Sepzok asset kit catalog — online-upgradable WebGL art modules (parallel to agent-constraints). */

export const ASSET_KIT_FORMAT = 'sepzap-asset-kit' as const
export const ASSET_KIT_SCHEMA_VERSION = 1 as const

/**
 * Core WebGL kits. Catalog meta stays in the SPA; bodies are not embedded.
 * Installed Android: one on-device pack (`webgl-core-ondevice`).
 * Desktop / iOS / Player: cloud fetch, same as other online modules.
 */
export const BUILTIN_CORE_MODULE_IDS = [
  'textures-core',
  'sfx-core',
  'character-kit',
] as const

/**
 * Online modules: catalog meta in SPA, bodies from hosting (no APK embed).
 */
export const CLOUD_ONLY_MODULE_IDS = [
  'textures-hi',
  'bgm-kit',
  'vfx-kit',
  'props-kit',
  'enemy-kit',
  'env-kit',
  'portrait-kit',
  'cc0-pbr',
  'cc0-hdri',
  'cc0-pbr-nature',
  'cc0-pbr-urban',
  'cc0-pbr-interior',
  'cc0-pbr-scifi',
  'cc0-pbr-fantasy',
  'cc0-pbr-horror',
  'cc0-pbr-arid',
  'cc0-pbr-industrial',
  'cc0-hdri-world',
  'p3d-studio',
] as const

/** All known module ids (on-device/cloud core + online). */
export const ALL_MODULE_IDS = [
  ...BUILTIN_CORE_MODULE_IDS,
  ...CLOUD_ONLY_MODULE_IDS,
] as const

/** Runtime art quality for asset kits (default medium = shipping baseline). */
export const ASSET_KIT_QUALITIES = ['low', 'medium', 'high'] as const
export type AssetKitQuality = (typeof ASSET_KIT_QUALITIES)[number]

export type AssetKitModuleId = (typeof ALL_MODULE_IDS)[number]

export interface AssetKitModuleMeta {
  id: string
  title: string
  global: string
  workspacePath: string
  bytes: number
  sha256: string
  file: string
  tags: string[]
  /** True when SPA ships a builtin body. Core kits are false (on-device / cloud). */
  builtin: boolean
  /** Optional SPDX license id (e.g. CC0-1.0). */
  license?: string
  /** Optional upstream pack page (not a runtime CDN asset URL). */
  sourceUrl?: string
  /** Optional short attribution. */
  attribution?: string
}

export interface AssetKitCatalog {
  format: typeof ASSET_KIT_FORMAT
  version: typeof ASSET_KIT_SCHEMA_VERSION
  packVersion: string
  minAppVersion: string
  modules: AssetKitModuleMeta[]
}

export interface AssetKitModuleBody {
  id: string
  sha256: string
  /** Module JS source (UMD IIFE assigning global). */
  body: string
}
