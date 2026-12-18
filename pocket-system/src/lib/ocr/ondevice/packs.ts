import { dropBlockedOfficialUrls } from '../../cloud/officialNetwork.ts'
import { isAllowedOnDeviceModelUrl } from '../../llm/ondevice/hosts.ts'
import { type OnDeviceOcrPackId } from './ids.ts'
import { rapidOcrModelScopeUrl } from './hosted.ts'
import { OCR_PACK_ROWS } from './packs.generated.ts'

export type OcrPackFile = {
  /** Path written under ocr-packs/<id>/ */
  path: string
  sha256: string
  bytes: number
  url: string
}

export type OcrPack = {
  id: OnDeviceOcrPackId
  license: string
  minAvailMb: number
  files: OcrPackFile[]
  bytes: number
}

function file(path: string, sha256: string, bytes: number, sourcePath: string): OcrPackFile {
  return {
    path,
    sha256,
    bytes,
    url: rapidOcrModelScopeUrl(sourcePath),
  }
}

export const OCR_PACKS: OcrPack[] = OCR_PACK_ROWS.map((row) => {
  const files = row.files.map((item) =>
    file(item.path, item.sha256, item.sizeBytes, item.sourcePath),
  )
  return {
    id: row.id as OnDeviceOcrPackId,
    license: row.license,
    minAvailMb: row.minAvailMb,
    files,
    bytes: files.reduce((sum, item) => sum + item.bytes, 0),
  }
})

export function getOcrPack(id: string): OcrPack | undefined {
  return OCR_PACKS.find((pack) => pack.id === id)
}

export function downloadUrlsForOcrPack(pack: OcrPack): string[] {
  return dropBlockedOfficialUrls(pack.files.map((item) => item.url))
}

export function resolveOcrPackSourceUrls(pack: OcrPack): {
  pocket: string
  original: string
} {
  return {
    pocket: '',
    original: pack.files[0]?.url || '',
  }
}

export function formatOcrPackMb(bytes: number): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}

export function assertOcrCatalogSafe(): void {
  for (const pack of OCR_PACKS) {
    if (pack.files.length < 4) {
      throw new Error(`ocr catalog ${pack.id}: need det/rec/cls/dict`)
    }
    for (const item of pack.files) {
      if (!item.sha256.trim() || item.sha256.length !== 64) {
        throw new Error(`ocr catalog ${pack.id}/${item.path}: missing sha256`)
      }
      if (item.bytes <= 0) {
        throw new Error(`ocr catalog ${pack.id}/${item.path}: missing bytes`)
      }
      if (!isAllowedOnDeviceModelUrl(item.url)) {
        throw new Error(`ocr catalog ${pack.id}/${item.path}: host not allowed`)
      }
      if (!/modelscope\.cn/.test(item.url)) {
        throw new Error(`ocr catalog ${pack.id}/${item.path}: ModelScope only`)
      }
    }
  }
}
