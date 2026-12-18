import { isBridgeSource } from '../bridgeChannel.ts'
import { isStorageMutation } from '../runtime.ts'

/** Host-visible error when peek-mode blocks a persistence bridge write. */
export const CREATE_UNDERLAY_PEEK_WRITE_DENIED =
  '创作窗口打开时底层运行只读，写入被拒绝'

export type HostPersistBridgeHit =
  | { kind: 'storage' }
  | { kind: 'request'; channel: string; id: number }

export function hostPersistBridgeHit(data: unknown): HostPersistBridgeHit | null {
  if (data && typeof data === 'object') {
    const req = data as { source?: string; type?: string; method?: string; id?: number }
    if (req.source === 'sepzok-files' && req.type === 'request' && typeof req.id === 'number' &&
        (req.method === 'writePrivate' || req.method === 'removePrivate')) {
      return { kind: 'request', channel: req.source, id: req.id }
    }
  }
  if (isStorageMutation(data)) {
    return { kind: 'storage' }
  }
  if (
    data &&
    typeof data === 'object' &&
    isBridgeSource(
      (data as { source?: string }).source,
      'sepzap-list-preview',
    ) &&
    (data as { type?: string }).type === 'request' &&
    typeof (data as { id?: number }).id === 'number'
  ) {
    const method = (data as { method?: string }).method
    if (method === 'get') return null
    if (method === 'set' || method === 'clear') {
      return {
        kind: 'request',
        channel: 'sepzap-list-preview',
        id: (data as { id: number }).id,
      }
    }
  }
  return null
}