import { resolveSlmProvidersView, selectReplyProvider } from './hostSlmPrefs.ts'

export type SlmPrefsMethod = 'getReplyProviders' | 'selectReplyProvider'

export interface SlmPrefsRequest {
  source: 'sepzok-reply-prefs'
  type: 'request'
  id: number
  method: SlmPrefsMethod
  params?: Record<string, unknown>
}

export function isSlmPrefsRequest(data: unknown): data is SlmPrefsRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as SlmPrefsRequest
  return (
    d.source === 'sepzok-reply-prefs' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleSlmPrefsRequest(req: SlmPrefsRequest): Promise<unknown> {
  switch (req.method) {
    case 'getReplyProviders':
      return resolveSlmProvidersView()
    case 'selectReplyProvider': {
      const id = String(req.params?.id || req.params?.pluginId || '').trim()
      return selectReplyProvider(id)
    }
    default:
      throw new Error(`未知本机模型偏好方法：${req.method}`)
  }
}
