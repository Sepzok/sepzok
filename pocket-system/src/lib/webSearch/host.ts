import type { ApiSettings } from '../../types.ts'
import { invokeGatewayCapability } from '../gateway/client.ts'
import type { InvokeResult } from '../gateway/types.ts'
import { loadSettings } from '../settings.ts'
import { readWebSearchQuery, type WebSearchDocument } from './contract.ts'
import { getWebSearchEngine, isLocalWebSearchEngine } from './engineRegistry.ts'
import { resolveWebSearchEngine } from './resolve.ts'
import { WEB_SEARCH_NOT_SHIPPED, webSearchCapabilityOn } from './shipped.ts'

function documentFromGateway(result: InvokeResult): WebSearchDocument {
  if (!result.ok || !result.result?.ok) {
    throw new Error(result.error || '联网搜索失败')
  }
  const data = result.result.data
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('联网搜索返回缺少 results')
  }
  const rec = data as Record<string, unknown>
  if (!Array.isArray(rec.results)) {
    throw new Error('联网搜索返回缺少 results')
  }
  return data as WebSearchDocument
}

export async function hostWebSearch(
  args: unknown,
  opts: {
    principal: string
    confirmToken?: string
    settings?: ApiSettings
    audience?: 'dialogue' | 'studio'
    invoke?: typeof invokeGatewayCapability
    fetchImpl?: typeof fetch
  },
): Promise<WebSearchDocument> {
  if (!webSearchCapabilityOn()) {
    throw new Error(WEB_SEARCH_NOT_SHIPPED)
  }
  const settings = opts.settings ?? loadSettings()
  const { query, count } = readWebSearchQuery(args)
  const engineId = resolveWebSearchEngine(settings, opts.audience ?? 'dialogue')
  if (isLocalWebSearchEngine(engineId)) {
    const engine = getWebSearchEngine(engineId)
    if (!engine) throw new Error(`联网搜索引擎未注册：${engineId}`)
    return engine.search({ query, count, settings, fetchImpl: opts.fetchImpl })
  }
  const invoke = opts.invoke ?? invokeGatewayCapability
  const result = await invoke(
    opts.principal,
    'sepzok-web',
    'web_search',
    args,
    opts.confirmToken,
  )
  return documentFromGateway(result)
}
