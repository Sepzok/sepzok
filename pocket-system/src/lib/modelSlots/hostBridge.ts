import { invokeGrantedModelSlot, listGrantedModelSlots } from './host.ts'

export type ModelSlotBridgeMethod = 'list' | 'invoke'

export interface ModelSlotBridgeRequest {
  source: 'sepzok-model-slots'
  type: 'request'
  id: number
  method: ModelSlotBridgeMethod
  params?: Record<string, unknown>
}

export function isModelSlotBridgeRequest(data: unknown): data is ModelSlotBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const row = data as ModelSlotBridgeRequest
  return (
    row.source === 'sepzok-model-slots' &&
    row.type === 'request' &&
    typeof row.id === 'number' &&
    (row.method === 'list' || row.method === 'invoke')
  )
}

export async function handleModelSlotBridgeRequest(
  req: ModelSlotBridgeRequest,
  granted: boolean,
): Promise<unknown> {
  if (req.method === 'list') {
    return { slots: listGrantedModelSlots(granted) }
  }
  const slotId = String(req.params?.slotId || '').trim()
  const type = String(req.params?.type || '').trim()
  const input = req.params?.input
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('输入不对')
  }
  return invokeGrantedModelSlot(granted, slotId, input as Record<string, unknown>, type)
}
