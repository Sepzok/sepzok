/** Runtime-downloadable ONNX Runtime arm64 native lib. Twin: OcrEngineManifest.kt */
import { isAllowedOnDeviceModelUrl } from '../../llm/ondevice/hosts.ts'

export const OCR_ENGINE_PACK_ID = 'ocr-engine-ondevice'
export const OCR_ENGINE_VERSION = '1.20.0'
export const OCR_ENGINE_ARCHIVE = 'onnxruntime-android-1.20.0.aar'
export const OCR_ENGINE_BYTES = 27_867_924
export const OCR_ENGINE_SHA256 =
  '07a8f71ef890afed8c6087a56220e6d558a492804276ee2dd7cb7f6262242027'
export const OCR_ENGINE_MIN_AVAIL_MB = 80

export const OCR_ENGINE_URL =
  'https://repo1.maven.org/maven2/com/microsoft/onnxruntime/onnxruntime-android/1.20.0/onnxruntime-android-1.20.0.aar'

export const OCR_ENGINE_SOURCE_URLS = {
  pocket: '',
  original: OCR_ENGINE_URL,
} as const

export type OcrEngineStatus = {
  linked: boolean
  installed: boolean
  version: string
  abi: string
  available: boolean
  bytes: number
}

export function formatOcrEngineMb(bytes = OCR_ENGINE_BYTES): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}

export function isOcrEnginePackId(packId: string | undefined): boolean {
  return packId === OCR_ENGINE_PACK_ID
}

export function assertOcrEngineCatalogSafe(): void {
  if (!OCR_ENGINE_SHA256.trim() || OCR_ENGINE_SHA256.length !== 64) {
    throw new Error('ocr engine: missing sha256')
  }
  if (/^7e0d0d0d/.test(OCR_ENGINE_SHA256)) {
    throw new Error('ocr engine: placeholder sha256')
  }
  if (OCR_ENGINE_BYTES <= 0) {
    throw new Error('ocr engine: missing bytes')
  }
  if (
    !/^https:\/\/repo1\.maven\.org\/maven2\/com\/microsoft\/onnxruntime\//.test(
      OCR_ENGINE_URL,
    )
  ) {
    throw new Error('ocr engine: Maven Central onnxruntime only')
  }
  if (!isAllowedOnDeviceModelUrl(OCR_ENGINE_URL)) {
    throw new Error('ocr engine: host not allowed')
  }
}
