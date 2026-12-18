import {
  resolveLlmProvidersView,
  selectLlmProvider,
} from './hostLlmPrefs.ts'

export type LlmPrefsMethod = 'getLlmProviders' | 'selectLlmProvider'

export interface LlmPrefsRequest {
  source: 'sepzap-ai-prefs'
  type: 'request'
  id: number
  method: LlmPrefsMethod
  params?: Record<string, unknown>
}

export function isLlmPrefsRequest(data: unknown): data is LlmPrefsRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as LlmPrefsRequest
  return (
    d.source === 'sepzap-ai-prefs' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleLlmPrefsRequest(req: LlmPrefsRequest): Promise<unknown> {
  switch (req.method) {
    case 'getLlmProviders':
      return resolveLlmProvidersView()
    case 'selectLlmProvider': {
      const id = String(req.params?.id || req.params?.pluginId || '').trim()
      return selectLlmProvider(id)
    }
    default:
      throw new Error(`未知 AI 偏好方法：${req.method}`)
  }
}
