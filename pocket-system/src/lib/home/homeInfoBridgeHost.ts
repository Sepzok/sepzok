import {
  clearHomeInfoNotices,
  normalizeHomeInfoSayInput,
  publishHomeInfoNotice,
} from './homeInfoNotices.ts'

export type HomeInfoBridgeMethod = 'say' | 'clear'

export interface HomeInfoBridgeRequest {
  source: 'sepzok-home-info'
  type: 'request'
  id: number
  method: HomeInfoBridgeMethod
  params?: Record<string, unknown>
}

export function isHomeInfoBridgeRequest(
  data: unknown,
): data is HomeInfoBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as HomeInfoBridgeRequest
  return (
    d.source === 'sepzok-home-info' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleHomeInfoBridgeRequest(
  appId: string,
  req: HomeInfoBridgeRequest,
): Promise<unknown> {
  switch (req.method) {
    case 'say': {
      const input = normalizeHomeInfoSayInput(req.params)
      const notice = publishHomeInfoNotice(appId, input)
      return { id: notice.id, text: notice.text, tag: notice.tag ?? null }
    }
    case 'clear': {
      const tag =
        req.params && typeof req.params.tag === 'string'
          ? req.params.tag.trim() || undefined
          : undefined
      const removed = clearHomeInfoNotices(appId, tag)
      return { ok: true, removed }
    }
    default:
      throw new Error(
        `未知信息栏方法：${String((req as HomeInfoBridgeRequest).method)}`,
      )
  }
}
