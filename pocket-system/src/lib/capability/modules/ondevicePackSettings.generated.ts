/** Generated from OCR and detect engine plugins. Do not edit. */
export const ONDEVICE_PACK_SETTINGS: Array<{
  id: string
  slot: 'ocr' | 'detect'
  titleKey: string
  install: 'pack'
  packId: string
  dependsOnPackIds: readonly string[]
  capability: string
  whenOnDeviceSettings: boolean
}> = [
  {
    id: "ocr-ondevice-zh",
    slot: "ocr",
    titleKey: "settings.page.ai.ondeviceOcr",
    install: 'pack',
    packId: "ocr-ondevice-zh",
    dependsOnPackIds: ["ocr-engine-ondevice"],
    capability: "ondevice.ocr",
    whenOnDeviceSettings: true,
  },
  {
    id: "detect-ondevice-face",
    slot: "detect",
    titleKey: "settings.ondeviceDetect.pack.detect-ondevice-face",
    install: 'pack',
    packId: "detect-ondevice-face",
    dependsOnPackIds: ["ocr-engine-ondevice"],
    capability: "ondevice.detect",
    whenOnDeviceSettings: true,
  },
  {
    id: "detect-ondevice-object",
    slot: "detect",
    titleKey: "settings.ondeviceDetect.pack.detect-ondevice-object",
    install: 'pack',
    packId: "detect-ondevice-object",
    dependsOnPackIds: ["ocr-engine-ondevice"],
    capability: "ondevice.detect",
    whenOnDeviceSettings: true,
  },
]
