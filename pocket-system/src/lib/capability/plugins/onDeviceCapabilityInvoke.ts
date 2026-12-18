import { ondeviceSlotBackendIdForSlot } from '../ondeviceEngines.generated.ts'
import { HOST_SLOTS } from '../slots.ts'

export async function invokePocketImageCapability(
  name: string,
  args: unknown,
): Promise<unknown> {
  const method = name === 'image_generation' || name === 'generate' ? 'generate' : name
  const { invokeHostSlot } = await import('../slotRouter.ts')
  return invokeHostSlot(HOST_SLOTS.imageGenerate, method, args, {
    preferredProviderId: ondeviceSlotBackendIdForSlot(HOST_SLOTS.imageGenerate),
  })
}

export async function invokePocketOcrCapability(
  name: string,
  args: unknown,
): Promise<unknown> {
  const method = name === 'ocr' || name === 'recognize' ? 'recognize' : name
  const { invokeHostSlot } = await import('../slotRouter.ts')
  return invokeHostSlot(HOST_SLOTS.visionOcr, method, args, {
    preferredProviderId: ondeviceSlotBackendIdForSlot(HOST_SLOTS.visionOcr),
  })
}

export async function invokePocketDetectCapability(
  name: string,
  args: unknown,
): Promise<unknown> {
  const method = name === 'detect' ? 'detect' : name
  const { invokeHostSlot } = await import('../slotRouter.ts')
  return invokeHostSlot(HOST_SLOTS.visionDetect, method, args, {
    preferredProviderId: ondeviceSlotBackendIdForSlot(HOST_SLOTS.visionDetect),
  })
}

export async function invokeDecisionCapability(
  name: string,
  args: unknown,
): Promise<unknown> {
  const method = name === 'systemOne' ? 'systemOne' : name
  const { invokeHostSlot } = await import('../slotRouter.ts')
  return invokeHostSlot(HOST_SLOTS.decisionEngine, method, args, {
    preferredProviderId: ondeviceSlotBackendIdForSlot(HOST_SLOTS.decisionEngine),
  })
}
