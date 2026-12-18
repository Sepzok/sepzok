/** Shipping builds that omit the on-device image engine resolve here. */
export type OnDeviceImagePackRow = {
  id: string
  fileName: string
  sha256: string
  sizeBytes: number
  license: string
  modelScopeId: string
  minTotalRamMb: number
  minAvailMb: number
  originalUrl: string
}

export const ONDEVICE_IMAGE_PACK_ROWS: OnDeviceImagePackRow[] = []
