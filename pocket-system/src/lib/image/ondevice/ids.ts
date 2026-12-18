export const IMAGE_ONDEVICE_FAST_ID = 'image-ondevice-fast'

export const IMAGE_ONDEVICE_PACK_IDS = [IMAGE_ONDEVICE_FAST_ID] as const

export type OnDeviceImagePackId = (typeof IMAGE_ONDEVICE_PACK_IDS)[number]

export function isOnDeviceImagePackId(id: string): id is OnDeviceImagePackId {
  return (IMAGE_ONDEVICE_PACK_IDS as readonly string[]).includes(id)
}
