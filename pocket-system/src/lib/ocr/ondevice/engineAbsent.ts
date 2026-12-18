/** Shipping builds that omit the on-device OCR engine resolve here. */
export const OCR_ENGINE_PACK_ID = 'ocr-engine-ondevice'
export const OCR_ENGINE_VERSION = '1.20.0'
export const OCR_ENGINE_ARCHIVE = 'onnxruntime-android-1.20.0.aar'
export const OCR_ENGINE_BYTES = 27_867_924
export const OCR_ENGINE_SHA256 =
  '07a8f71ef890afed8c6087a56220e6d558a492804276ee2dd7cb7f6262242027'
export const OCR_ENGINE_MIN_AVAIL_MB = 80

export const OCR_ENGINE_URL = ''

export const OCR_ENGINE_SOURCE_URLS = {
  pocket: '',
  original: '',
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

export function assertOcrEngineCatalogSafe(): void {}
