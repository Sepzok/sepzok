import type { AiProviderConfig, ApiSettings } from '../../../src/types.ts'
import { hostDialogueModel, hostStandardChatModel } from '../../../src/lib/gateway/syncLlm.ts'
import { findProvider } from '../../../src/lib/llm/aiProviders.ts'
import {
  DEEPSEEK_PRO_MODEL,
  preset as defaultByokPreset,
  remapRetiredDeepSeekModelId,
} from '../../../src/lib/llm/presets.generated.ts'
import type { WebSearchDocument } from '../../../src/lib/webSearch/contract.ts'
import type {
  WebSearchAudience,
  WebSearchEngine,
  WebSearchEngineRequest,
} from '../../../src/lib/webSearch/engineRegistry.ts'
import { parseDeepSeekSearchHits } from './deepseekParse.ts'

export const DEEPSEEK_WEB_SEARCH_ENGINE_ID = 'deepseek'

export function isDeepSeekByokProvider(provider: AiProviderConfig | undefined): boolean {
  if (!provider || provider.kind !== 'chat_completions') return false
  if (provider.id === defaultByokPreset.providerId) return true
  return (provider.baseUrl || '').toLowerCase().includes(defaultByokPreset.hostIncludes)
}

function standardBindingProvider(settings: ApiSettings): AiProviderConfig | undefined {
  const binding = settings.effortBindings?.standard
  return binding ? findProvider(settings.providers || [], binding.providerId) : undefined
}

/** DeepSeek Pro with a BYOK provider uses DeepSeek's server web_search. Flash ignores that tool. */
function appliesToSettings(settings: ApiSettings, audience: WebSearchAudience): boolean {
  const modelId = remapRetiredDeepSeekModelId(
    audience === 'studio' ? hostStandardChatModel(settings) : hostDialogueModel(settings),
  )
  if (modelId !== DEEPSEEK_PRO_MODEL) return false
  return isDeepSeekByokProvider(standardBindingProvider(settings))
}

export function deepseekSearchCredentials(settings: ApiSettings): {
  apiKey: string
  baseUrl: string
} {
  const provider = standardBindingProvider(settings)
  if (!isDeepSeekByokProvider(provider)) {
    throw new Error('DeepSeek 联网搜索需要自带的 DeepSeek 接口')
  }
  const apiKey = provider?.apiKey?.trim() || ''
  if (!apiKey) {
    throw new Error('DeepSeek 联网搜索需要 API Key')
  }
  return {
    apiKey,
    baseUrl: (provider?.baseUrl || defaultByokPreset.baseUrl).replace(/\/$/, ''),
  }
}

export function deepseekResponsesUrl(baseUrl: string): string {
  const origin = baseUrl.replace(/\/$/, '').replace(/\/v1$/i, '')
  return `${origin}/responses`
}

export async function searchWithDeepSeek(input: {
  query: string
  count: number
  apiKey: string
  baseUrl: string
  fetchImpl?: typeof fetch
}): Promise<WebSearchDocument> {
  const fetchImpl = input.fetchImpl || fetch
  const endpoint = deepseekResponsesUrl(input.baseUrl)
  let response: Response
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: DEEPSEEK_PRO_MODEL,
        input: input.query,
        tools: [{ type: 'web_search' }],
        tool_choice: 'required',
        max_output_tokens: 2048,
      }),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`DeepSeek 联网搜索请求失败：${message}`)
  }
  const text = await response.text()
  let payload: unknown = null
  try {
    payload = text ? JSON.parse(text) : null
  } catch {
    throw new Error(`DeepSeek 联网搜索返回非 JSON（HTTP ${response.status}）`)
  }
  if (!response.ok) {
    const rec = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {}
    const error = rec.error && typeof rec.error === 'object' ? (rec.error as Record<string, unknown>) : {}
    const message = String(error.message || rec.message || `HTTP ${response.status}`)
    throw new Error(`DeepSeek 联网搜索失败：${message}`)
  }
  const results = parseDeepSeekSearchHits(payload, input.count)
  if (!results.length) {
    throw new Error('DeepSeek 联网搜索没有返回来源')
  }
  return {
    provider: DEEPSEEK_WEB_SEARCH_ENGINE_ID,
    intent: 'search',
    query: input.query,
    results,
  }
}

export const deepseekWebSearchEngine: WebSearchEngine = {
  id: DEEPSEEK_WEB_SEARCH_ENGINE_ID,
  label: 'DeepSeek',
  gatewayProvider: DEEPSEEK_WEB_SEARCH_ENGINE_ID,
  applies: appliesToSettings,
  search(input: WebSearchEngineRequest): Promise<WebSearchDocument> {
    const creds = deepseekSearchCredentials(input.settings)
    return searchWithDeepSeek({
      query: input.query,
      count: input.count,
      apiKey: creds.apiKey,
      baseUrl: creds.baseUrl,
      fetchImpl: input.fetchImpl,
    })
  },
}
