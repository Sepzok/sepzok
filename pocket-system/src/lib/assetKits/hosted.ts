import {
  ASSET_KIT_HOST_BASE,
  pocketHostedAssetModuleUrl,
} from '../cloud/pocketPackHost.ts'
import { officialNetworkAllowed } from '../cloud/officialNetwork.js'

/**
 * Fat kit bodies live on CloudBase hosting (not inlined into srcdoc).
 * Keep ids in sync with scripts/lib/hosted-asset-kit-bodies.mjs.
 */
export const HOSTED_ASSET_KIT_HOST_BASE = ASSET_KIT_HOST_BASE

/** module id → workspace path (ensure / HTML script). */
export const HOSTED_ASSET_KIT_WORKSPACE = {
  'textures-hi': 'lib/starterAssetsHi.js',
  'vfx-kit': 'lib/vfxKit.js',
  'portrait-kit': 'lib/portraitKit.js',
  'cc0-pbr': 'lib/cc0Pbr.js',
  'cc0-hdri': 'lib/cc0Hdri.js',
  'cc0-pbr-nature': 'lib/cc0PbrNature.js',
  'cc0-pbr-urban': 'lib/cc0PbrUrban.js',
  'cc0-pbr-interior': 'lib/cc0PbrInterior.js',
  'cc0-pbr-scifi': 'lib/cc0PbrScifi.js',
  'cc0-pbr-fantasy': 'lib/cc0PbrFantasy.js',
  'cc0-pbr-horror': 'lib/cc0PbrHorror.js',
  'cc0-pbr-arid': 'lib/cc0PbrArid.js',
  'cc0-pbr-industrial': 'lib/cc0PbrIndustrial.js',
  'cc0-hdri-world': 'lib/cc0HdriWorld.js',
  'p3d-studio': 'lib/p3dStudio.js',
} as const

export type HostedAssetKitId = keyof typeof HOSTED_ASSET_KIT_WORKSPACE

export const HOSTED_ASSET_KIT_IDS = Object.keys(
  HOSTED_ASSET_KIT_WORKSPACE,
) as HostedAssetKitId[]

export function normalizeAssetKitWorkspacePath(path: string): string {
  return path.trim().replace(/^\.\//, '').replace(/^\/+/, '')
}

export function hostedAssetKitModuleUrl(id: string): string {
  return pocketHostedAssetModuleUrl(HOSTED_ASSET_KIT_HOST_BASE, id)
}

/** Every catalog kit loads from hosting (or on-device URL), never as a workspace JS string. */
export const EXTERNAL_ASSET_KIT_WORKSPACE = {
  'textures-core': 'lib/starterAssets.js',
  'textures-hi': 'lib/starterAssetsHi.js',
  'sfx-core': 'lib/sfxAssets.js',
  'sfx-hi': 'lib/sfxAssetsHi.js',
  'character-kit': 'lib/characterKit.js',
  'bgm-kit': 'lib/bgmKit.js',
  'ui-kit': 'lib/uiKit.js',
  'vfx-kit': 'lib/vfxKit.js',
  'props-kit': 'lib/propsKit.js',
  'sprites-2d': 'lib/sprites2d.js',
  'actor2d-core': 'lib/actor2dCore.js',
  'enemy-kit': 'lib/enemyKit.js',
  'icon-kit': 'lib/iconKit.js',
  'env-kit': 'lib/envKit.js',
  'portrait-kit': 'lib/portraitKit.js',
  'vo-kit': 'lib/voKit.js',
  'cc0-pbr': 'lib/cc0Pbr.js',
  'cc0-hdri': 'lib/cc0Hdri.js',
  'cc0-pbr-nature': 'lib/cc0PbrNature.js',
  'cc0-pbr-urban': 'lib/cc0PbrUrban.js',
  'cc0-pbr-interior': 'lib/cc0PbrInterior.js',
  'cc0-pbr-scifi': 'lib/cc0PbrScifi.js',
  'cc0-pbr-fantasy': 'lib/cc0PbrFantasy.js',
  'cc0-pbr-horror': 'lib/cc0PbrHorror.js',
  'cc0-pbr-arid': 'lib/cc0PbrArid.js',
  'cc0-pbr-industrial': 'lib/cc0PbrIndustrial.js',
  'cc0-hdri-world': 'lib/cc0HdriWorld.js',
  'p3d-studio': 'lib/p3dStudio.js',
} as const

export type ExternalAssetKitId = keyof typeof EXTERNAL_ASSET_KIT_WORKSPACE

export const EXTERNAL_ASSET_KIT_IDS = Object.keys(
  EXTERNAL_ASSET_KIT_WORKSPACE,
) as ExternalAssetKitId[]

export function hostedAssetKitIdForWorkspacePath(
  path: string,
): HostedAssetKitId | null {
  const norm = normalizeAssetKitWorkspacePath(path)
  for (const id of HOSTED_ASSET_KIT_IDS) {
    if (HOSTED_ASSET_KIT_WORKSPACE[id] === norm) return id
  }
  return null
}

export function externalAssetKitIdForWorkspacePath(
  path: string,
): ExternalAssetKitId | null {
  const norm = normalizeAssetKitWorkspacePath(path)
  for (const id of EXTERNAL_ASSET_KIT_IDS) {
    if (EXTERNAL_ASSET_KIT_WORKSPACE[id] === norm) return id
  }
  return null
}

/** CloudBase hosting URL for any catalog kit; null → inline workspace body. */
export function hostedScriptSrcForWorkspacePath(path: string): string | null {
  if (!officialNetworkAllowed()) return null
  const id = externalAssetKitIdForWorkspacePath(path)
  if (!id) return null
  const url = hostedAssetKitModuleUrl(id)
  return url || null
}

export function isHostedAssetKitWorkspacePath(path: string): boolean {
  return hostedAssetKitIdForWorkspacePath(path) != null
}

export function isExternalAssetKitWorkspacePath(path: string): boolean {
  return externalAssetKitIdForWorkspacePath(path) != null
}
