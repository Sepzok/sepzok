/**
 * One on-device pack for the three WebGL core kits (not SPA/APK builtin).
 * Twin: `plugins/asset-library/android/src/main/kotlin/app/sepzok/plugin/assetlibrary/WebglCorePackManifest.kt`.
 */
import { ASSET_KIT_HOST_BASE, pocketHostedAssetModuleUrl } from '../cloud/pocketPackHost.ts'
import { BUILTIN_CORE_MODULE_IDS } from './types.ts'

export const WEBGL_CORE_ONDEVICE_PACK_ID = 'webgl-core-ondevice'

export const WEBGL_CORE_ONDEVICE_BYTES = 4_091_138

/** Virtual HTTPS origin served from filesDir/asset-kits/ (PathHandler). */
export const WEBGL_CORE_NATIVE_ORIGIN =
  'https://appassets.androidplatform.net/ondevice-asset-kits'

export const WEBGL_CORE_INSTALL_REL = 'webgl-core'

export const WEBGL_CORE_ONDEVICE_FILES = [
  {
    id: 'textures-core' as const,
    fileName: 'textures-core.js',
    bytes: 2_676_798,
    sha256: 'eb9a65122027159baaae0ee063c35823a11b68f498610884edb50bc84cf1e643',
  },
  {
    id: 'sfx-core' as const,
    fileName: 'sfx-core.js',
    bytes: 576_005,
    sha256: '2e08e11d18b7f255d4c466e62048dc857cabc2b8c90301ece5e16a331fb84678',
  },
  {
    id: 'character-kit' as const,
    fileName: 'character-kit.js',
    bytes: 838_335,
    sha256: '64c31b522324abbb619299ebc0b87a7d821b83342e2b441f44ad204ffab773b3',
  },
] as const

export type WebglCoreOnDeviceModuleId =
  (typeof WEBGL_CORE_ONDEVICE_FILES)[number]['id']

export function isWebglCoreOnDeviceModuleId(
  id: string,
): id is WebglCoreOnDeviceModuleId {
  return (BUILTIN_CORE_MODULE_IDS as readonly string[]).includes(id.trim())
}

export function isWebglCoreOnDevicePackId(id: string): boolean {
  return id.trim() === WEBGL_CORE_ONDEVICE_PACK_ID
}

export function hostedWebglCoreModuleUrl(moduleId: string): string {
  const row = WEBGL_CORE_ONDEVICE_FILES.find((f) => f.id === moduleId.trim())
  if (!row) throw new Error(`unknown webgl core module: ${moduleId}`)
  return pocketHostedAssetModuleUrl(ASSET_KIT_HOST_BASE, row.id)
}

export function nativeWebglCoreModuleUrl(moduleId: string): string {
  const row = WEBGL_CORE_ONDEVICE_FILES.find((f) => f.id === moduleId.trim())
  if (!row) throw new Error(`unknown webgl core module: ${moduleId}`)
  return `${WEBGL_CORE_NATIVE_ORIGIN}/${WEBGL_CORE_INSTALL_REL}/${row.fileName}`
}

export function webglCoreOnDeviceFile(moduleId: string) {
  return WEBGL_CORE_ONDEVICE_FILES.find((f) => f.id === moduleId.trim()) ?? null
}
