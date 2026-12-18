import { dropBlockedOfficialUrls } from '../../cloud/officialNetwork.ts'
import { type OnDeviceImagePackId } from './ids.ts'
import { ONDEVICE_IMAGE_PACK_ROWS } from './catalog.generated.ts'
import { modelScopeResolveUrl } from '../../llm/ondevice/hosted.ts'
import { isAllowedOnDeviceModelUrl } from '../../llm/ondevice/hosts.ts'

export type OnDeviceImagePackUrls = {
  /** Empty until the pack is on CloudBase static hosting. */
  pocket: string
  /** ModelScope — the only in-app download URL. */
  cnMirror: string
  /** Hugging Face original. PackSourceLinks / docs only; not downloadable in-app. */
  original: string
}

export type OnDeviceImagePack = {
  id: OnDeviceImagePackId
  fileName: string
  sha256: string
  sizeBytes: number
  license: string
  modelScopeId: string
  minTotalRamMb: number
  urls: OnDeviceImagePackUrls
}

export const ONDEVICE_IMAGE_PACKS: OnDeviceImagePack[] = ONDEVICE_IMAGE_PACK_ROWS.map(
  (row) => ({
    id: row.id as OnDeviceImagePackId,
    fileName: row.fileName,
    sha256: row.sha256,
    sizeBytes: row.sizeBytes,
    license: row.license,
    modelScopeId: row.modelScopeId,
    minTotalRamMb: row.minTotalRamMb,
    urls: {
      pocket: '',
      cnMirror: modelScopeResolveUrl(row.modelScopeId, row.fileName),
      original: row.originalUrl,
    },
  }),
)

export function getOnDeviceImagePack(id: string): OnDeviceImagePack | undefined {
  return ONDEVICE_IMAGE_PACKS.find((pack) => pack.id === id)
}

export function downloadUrlsForImagePack(pack: OnDeviceImagePack): string[] {
  return dropBlockedOfficialUrls(
    [pack.urls.pocket.trim(), pack.urls.cnMirror.trim()].filter(Boolean),
  )
}

/** PackSourceLinks: pocket (if hosted) + 境内魔搭。HF 不进这一栏。 */
export function resolveOnDeviceImageSourceUrls(pack: OnDeviceImagePack): {
  pocket: string
  original: string
} {
  return {
    pocket: pack.urls.pocket.trim(),
    original: pack.urls.cnMirror.trim(),
  }
}

export function formatOnDeviceImageMb(bytes: number): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}

export function assertOnDeviceImageCatalogSafe(): void {
  for (const pack of ONDEVICE_IMAGE_PACKS) {
    if (!pack.sha256.trim() || pack.sha256.length !== 64) {
      throw new Error(`ondevice image catalog ${pack.id}: missing sha256`)
    }
    if (!pack.urls.cnMirror.trim()) {
      throw new Error(`ondevice image catalog ${pack.id}: missing China URL`)
    }
    for (const url of downloadUrlsForImagePack(pack)) {
      if (!isAllowedOnDeviceModelUrl(url)) {
        throw new Error(`ondevice image catalog ${pack.id}: host not allowed`)
      }
    }
    if (pack.urls.pocket.trim() && !isAllowedOnDeviceModelUrl(pack.urls.pocket)) {
      throw new Error(`ondevice image catalog ${pack.id}: pocket host not allowed`)
    }
  }
}

assertOnDeviceImageCatalogSafe()
