/** Shipping builds that omit the on-device detect engine resolve here. */
export const DETECT_ZOO_TAG = ''

export type DetectPackFileRow = {
  path: string
  sha256: string
  sizeBytes: number
  modelDir: string
}

export type DetectPackRow = {
  id: string
  kind: string
  license: string
  minAvailMb: number
  files: DetectPackFileRow[]
}

export const DETECT_PACK_ROWS: DetectPackRow[] = []
