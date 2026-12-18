import { dropBlockedOfficialUrls } from '../../cloud/officialNetwork.ts'
import { isAllowedOnDeviceModelUrl } from '../../llm/ondevice/hosts.ts'
import { DETECT_PACK_HOST_BASE, opencvZooModelUrl, pocketHostedDetectPackUrl } from './hosted.ts'
import { type OnDeviceDetectPackId } from './ids.ts'
import { DETECT_PACK_ROWS, DETECT_ZOO_TAG } from './packs.generated.ts'

const ZOO_TAG = DETECT_ZOO_TAG

export type DetectPackFile = {
  path: string
  sha256: string
  bytes: number
  /** Official CloudBase host — tried first. */
  url: string
  /** opencv_zoo tag fallback / PackSourceLinks original. */
  original: string
}

export type DetectPack = {
  id: OnDeviceDetectPackId
  kind: 'face' | 'object'
  license: string
  minAvailMb: number
  files: DetectPackFile[]
  bytes: number
}

function zooUrl(modelDir: string, filename: string): string {
  return opencvZooModelUrl(ZOO_TAG, modelDir, filename)
}

function packFile(
  packId: OnDeviceDetectPackId,
  modelDir: string,
  filename: string,
  sha256: string,
  bytes: number,
): DetectPackFile {
  return {
    path: filename,
    sha256,
    bytes,
    url: pocketHostedDetectPackUrl(packId, filename),
    original: zooUrl(modelDir, filename),
  }
}

export const DETECT_PACKS: DetectPack[] = DETECT_PACK_ROWS.map((row) => {
  const files = row.files.map((item) =>
    packFile(
      row.id as OnDeviceDetectPackId,
      item.modelDir,
      item.path,
      item.sha256,
      item.sizeBytes,
    ),
  )
  return {
    id: row.id as OnDeviceDetectPackId,
    kind: row.kind as DetectPack['kind'],
    license: row.license,
    minAvailMb: row.minAvailMb,
    files,
    bytes: files.reduce((sum, item) => sum + item.bytes, 0),
  }
})

export function getDetectPack(id: string): DetectPack | undefined {
  return DETECT_PACKS.find((pack) => pack.id === id)
}

export function downloadUrlsForDetectPack(pack: DetectPack): string[] {
  return dropBlockedOfficialUrls(
    pack.files.flatMap((item) => [item.url, item.original].filter(Boolean)),
  )
}

export function resolveDetectPackSourceUrls(pack: DetectPack): {
  pocket: string
  original: string
} {
  return {
    pocket: pack.files[0]?.url || '',
    original: pack.files[0]?.original || '',
  }
}

export function formatDetectPackMb(bytes: number): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)) || 1)
}

export function assertDetectCatalogSafe(): void {
  for (const pack of DETECT_PACKS) {
    if (pack.files.length < 1) {
      throw new Error(`detect catalog ${pack.id}: need onnx`)
    }
    for (const item of pack.files) {
      if (!item.sha256.trim() || item.sha256.length !== 64) {
        throw new Error(`detect catalog ${pack.id}/${item.path}: missing sha256`)
      }
      if (item.bytes <= 0) {
        throw new Error(`detect catalog ${pack.id}/${item.path}: missing bytes`)
      }
      if (item.url.trim()) {
        if (!isAllowedOnDeviceModelUrl(item.url)) {
          throw new Error(`detect catalog ${pack.id}/${item.path}: host not allowed`)
        }
        if (!/\/detect-packs\//.test(item.url)) {
          throw new Error(`detect catalog ${pack.id}/${item.path}: official /detect-packs/ first`)
        }
      } else if (DETECT_PACK_HOST_BASE.trim()) {
        throw new Error(`detect catalog ${pack.id}/${item.path}: official /detect-packs/ first`)
      }
      if (!isAllowedOnDeviceModelUrl(item.original)) {
        throw new Error(`detect catalog ${pack.id}/${item.path}: original host not allowed`)
      }
      if (!/github\.com\/opencv\/opencv_zoo\/raw\/4\.10\.0\//.test(item.original)) {
        throw new Error(`detect catalog ${pack.id}/${item.path}: opencv_zoo 4.10.0 only`)
      }
      if (/master|ultralytics|yolov8|mlkit/i.test(`${item.url} ${item.original}`)) {
        throw new Error(`detect catalog ${pack.id}/${item.path}: forbidden source`)
      }
    }
  }
}
