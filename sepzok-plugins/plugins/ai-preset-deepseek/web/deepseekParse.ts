import type { WebSearchHit } from '../../../src/lib/webSearch/contract.ts'

function hit(url: unknown, title: unknown, snippet: unknown): WebSearchHit | null {
  const href = String(url || '').trim()
  if (!href.startsWith('http://') && !href.startsWith('https://')) return null
  return {
    title: String(title || '').trim() || href,
    url: href,
    snippet: String(snippet || '').trim(),
  }
}

function pushHit(out: WebSearchHit[], seen: Set<string>, row: WebSearchHit | null) {
  if (!row || seen.has(row.url)) return
  seen.add(row.url)
  out.push(row)
}

function readSources(node: unknown, out: WebSearchHit[], seen: Set<string>) {
  if (!node || typeof node !== 'object') return
  const rec = node as Record<string, unknown>
  const sources = rec.sources ?? rec.results
  if (!Array.isArray(sources)) return
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue
    const row = source as Record<string, unknown>
    pushHit(out, seen, hit(row.url, row.title, row.snippet ?? row.passage ?? row.text))
  }
}

function walk(node: unknown, out: WebSearchHit[], seen: Set<string>, depth: number) {
  if (depth > 8 || node == null) return
  if (Array.isArray(node)) {
    for (const item of node) walk(item, out, seen, depth + 1)
    return
  }
  if (typeof node !== 'object') return
  const rec = node as Record<string, unknown>
  const type = String(rec.type || '')
  if (type === 'url_citation' || type === 'web_search_result') {
    pushHit(out, seen, hit(rec.url, rec.title, rec.snippet ?? rec.text))
  }
  if (type === 'web_search_call') readSources(rec.action, out, seen)
  readSources(rec, out, seen)
  if (Array.isArray(rec.annotations)) walk(rec.annotations, out, seen, depth + 1)
  if (Array.isArray(rec.content)) walk(rec.content, out, seen, depth + 1)
  if (Array.isArray(rec.output)) walk(rec.output, out, seen, depth + 1)
}

/** Structured hits only. Assistant prose is not a result list. */
export function parseDeepSeekSearchHits(payload: unknown, count: number): WebSearchHit[] {
  const out: WebSearchHit[] = []
  const seen = new Set<string>()
  walk(payload, out, seen, 0)
  return out.slice(0, count)
}
