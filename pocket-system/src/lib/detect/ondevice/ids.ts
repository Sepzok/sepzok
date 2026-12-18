/** Host plugin / pack ids for on-device face and object detect. */

export const DETECT_ONDEVICE_FACE_ID = 'detect-ondevice-face'
export const DETECT_ONDEVICE_OBJECT_ID = 'detect-ondevice-object'

export const DETECT_ONDEVICE_PACK_IDS = [
  DETECT_ONDEVICE_FACE_ID,
  DETECT_ONDEVICE_OBJECT_ID,
] as const

export type OnDeviceDetectPackId = (typeof DETECT_ONDEVICE_PACK_IDS)[number]
export type DetectKind = 'face' | 'object'

export function isOnDeviceDetectPackId(id: string): id is OnDeviceDetectPackId {
  return (DETECT_ONDEVICE_PACK_IDS as readonly string[]).includes(id)
}

export function packIdForDetectKind(kind: DetectKind): OnDeviceDetectPackId {
  return kind === 'face' ? DETECT_ONDEVICE_FACE_ID : DETECT_ONDEVICE_OBJECT_ID
}

export function detectKindForPackId(id: string): DetectKind | null {
  if (id === DETECT_ONDEVICE_FACE_ID) return 'face'
  if (id === DETECT_ONDEVICE_OBJECT_ID) return 'object'
  return null
}
