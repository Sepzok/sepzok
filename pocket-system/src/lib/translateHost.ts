import { isBridgeSource } from './bridgeChannel.ts'
import { translateText } from './translate/facade.ts'

export type TranslateBridgeMethod = 'translate'

export interface TranslateBridgeRequest {
  source: 'sepzok-translate'
  type: 'request'
  id: number
  method: TranslateBridgeMethod
  params?: Record<string, unknown>
}

export function isTranslateBridgeRequest(data: unknown): data is TranslateBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const rec = data as Record<string, unknown>
  return (
    isBridgeSource(rec.source, 'sepzok-translate') &&
    rec.type === 'request' &&
    rec.method === 'translate' &&
    typeof rec.id === 'number'
  )
}

export async function handleTranslateBridgeRequest(
  req: TranslateBridgeRequest,
): Promise<{ text: string }> {
  return translateText(req.params || {})
}
