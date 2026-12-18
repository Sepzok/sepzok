import { assertSlotReady, ModelSlotInvokeError } from './invoke.ts'
import { runModelSlot } from './runNative.ts'
import { currentModelSlot, getModelSlot, listPublicModelSlots } from './store.ts'
import { isModelSlotType, type ModelSlotPublic } from './types.ts'

export function listGrantedModelSlots(granted: boolean): ModelSlotPublic[] {
  if (!granted) return []
  return listPublicModelSlots()
}

export async function invokeGrantedModelSlot(
  granted: boolean,
  slotId: string,
  input: Record<string, unknown>,
  type = '',
): Promise<Record<string, unknown>> {
  if (!granted) {
    throw new ModelSlotInvokeError('这个应用还不能用模型槽位', 'not_granted')
  }
  if (/[/\\]|https?:|\.so\b/i.test(slotId)) {
    throw new ModelSlotInvokeError('槽位编号无效', 'bad_id')
  }
  const slot = slotId
    ? getModelSlot(slotId)
    : isModelSlotType(type)
      ? currentModelSlot(type)
      : null
  if (!slot) throw new ModelSlotInvokeError('没有这个槽位', 'missing_slot')
  assertSlotReady(slot, input)
  return runModelSlot(slot, input)
}
