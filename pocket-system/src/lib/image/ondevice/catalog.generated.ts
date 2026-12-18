/** Generated from the image engine plugin. Do not edit. */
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

export const ONDEVICE_IMAGE_PACK_ROWS: OnDeviceImagePackRow[] = [
  {
    id: "image-ondevice-fast",
    fileName: "sd_turbo.safetensors",
    sha256: "3f067a1b943cf162f2b8f8588f6cf5824bd5b4c7d1d88d87164b9ca123616549",
    sizeBytes: 5214561328,
    license: "Stability AI Community License",
    modelScopeId: "AI-ModelScope/sd-turbo",
    minTotalRamMb: 6144,
    minAvailMb: 5500,
    originalUrl: "https://huggingface.co/stabilityai/sd-turbo/resolve/main/sd_turbo.safetensors",
  },
]
