/** Shared document for every web-search engine. News stays on the cloud route. */

/** Cloud route id. Local engines use their registered ids. */
export const CLOUD_WEB_SEARCH_ENGINE = 'wsa'

export type WebSearchEngineId = string

export type WebSearchHit = {
  title: string
  url: string
  snippet: string
  source?: string
}

export type WebSearchDocument = {
  provider: string
  intent: 'search'
  query: string
  results: WebSearchHit[]
}

export function readWebSearchQuery(args: unknown): { query: string; count: number } {
  const rec =
    args && typeof args === 'object' ? (args as Record<string, unknown>) : {}
  const body =
    rec.body && typeof rec.body === 'object'
      ? (rec.body as Record<string, unknown>)
      : rec
  const query = String(body.query ?? '').trim()
  if (!query) {
    throw new Error('需要搜索关键词 query')
  }
  let count = Number(body.count ?? 8)
  if (!Number.isFinite(count) || count < 1) count = 8
  count = Math.min(10, Math.floor(count))
  return { query, count }
}
