import { ONDEVICE_MODEL_FAMILIES } from '../ondeviceModelIds.generated.ts'
import type { OnDeviceModelFamily, OnDeviceModelFamilyId } from '../ondeviceModelIds.generated.ts'

export type { OnDeviceModelFamily, OnDeviceModelFamilyId }
export { ONDEVICE_MODEL_FAMILIES }

export function getOnDeviceFamily(
  id: OnDeviceModelFamilyId,
): OnDeviceModelFamily | undefined {
  return ONDEVICE_MODEL_FAMILIES.find((family) => family.id === id)
}

export function sortedOnDeviceFamilies(): OnDeviceModelFamily[] {
  return [...ONDEVICE_MODEL_FAMILIES].sort((a, b) => a.order - b.order)
}
