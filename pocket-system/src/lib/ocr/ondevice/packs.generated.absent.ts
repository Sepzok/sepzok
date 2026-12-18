/** Shipping builds that omit the on-device OCR engine resolve here. */
export const OCR_PINNED_REVISION = ''

export type OcrPackFileRow = {
  path: string
  role: 'det' | 'rec' | 'cls' | 'keys'
  sha256: string
  sizeBytes: number
  sourcePath: string
}

export type OcrPackRow = {
  id: string
  license: string
  minAvailMb: number
  files: OcrPackFileRow[]
}

export const OCR_PACK_ROWS: OcrPackRow[] = []
