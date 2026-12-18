/** Host plugin / pack ids for on-device OCR. */

export const OCR_ONDEVICE_ZH_ID = 'ocr-ondevice-zh'

export const OCR_ONDEVICE_PACK_IDS = [OCR_ONDEVICE_ZH_ID] as const

export type OnDeviceOcrPackId = (typeof OCR_ONDEVICE_PACK_IDS)[number]

export function isOnDeviceOcrPackId(id: string): id is OnDeviceOcrPackId {
  return (OCR_ONDEVICE_PACK_IDS as readonly string[]).includes(id)
}
