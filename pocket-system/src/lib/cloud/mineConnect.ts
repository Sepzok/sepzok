/**
 * Connect payload for 「我的服务」 (text + QR).
 * Prefix: sepzok-mine:v1: + JSON { sepzokMine, apiBase, label? }
 */
export const MINE_CONNECT_PREFIX = 'sepzok-mine:v1:'
export const MINE_CONNECT_VERSION = 'v1' as const
/** Query key: open host with connect payload → confirm modal (one step). */
export const MINE_CONNECT_QUERY = 'pocket-mine'

export type MineConnectDraft = {
  apiBase: string
  label?: string
}

export type ParseMineConnectResult =
  | { ok: true; draft: MineConnectDraft; matchedText: string }
  | { ok: false; error: string }

function isHttpUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export function normalizeMineApiBase(raw: string): string | null {
  const base = String(raw || '')
    .trim()
    .replace(/\/$/, '')
  if (!base || !isHttpUrl(base)) return null
  return base
}

export function encodeMineConnectPayload(draft: MineConnectDraft): string {
  const apiBase = normalizeMineApiBase(draft.apiBase)
  if (!apiBase) throw new Error('mine connect: apiBase required')
  const body: Record<string, string> = {
    sepzokMine: MINE_CONNECT_VERSION,
    apiBase,
  }
  const label = (draft.label || '').trim().slice(0, 40)
  if (label) body.label = label
  return MINE_CONNECT_PREFIX + JSON.stringify(body)
}

function parseBody(raw: unknown): MineConnectDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = raw as Record<string, unknown>
  const ver = typeof o.sepzokMine === 'string' ? o.sepzokMine.trim() : ''
  if (ver !== MINE_CONNECT_VERSION) return null
  const apiBase = normalizeMineApiBase(
    typeof o.apiBase === 'string' ? o.apiBase : '',
  )
  if (!apiBase) return null
  const label =
    typeof o.label === 'string' ? o.label.trim().slice(0, 40) : undefined
  return label ? { apiBase, label } : { apiBase }
}

function extractMineConnectEmbedded(text: string): string | null {
  const fromQuery = (() => {
    try {
      const u = new URL(text)
      const q = u.searchParams.get(MINE_CONNECT_QUERY)?.trim()
      if (!q) return null
      try {
        return decodeURIComponent(q)
      } catch {
        return q
      }
    } catch {
      return null
    }
  })()
  if (fromQuery) return fromQuery
  const idx = text.indexOf(MINE_CONNECT_PREFIX)
  if (idx >= 0) return text.slice(idx).trim()
  return null
}

export function parseMineConnectPayload(raw: string): ParseMineConnectResult {
  const text = String(raw || '').trim()
  if (!text) return { ok: false, error: 'empty' }

  if (
    !text.startsWith(MINE_CONNECT_PREFIX) &&
    !text.startsWith('{') &&
    (text.includes(MINE_CONNECT_QUERY) || text.includes(MINE_CONNECT_PREFIX))
  ) {
    const embedded = extractMineConnectEmbedded(text)
    if (embedded && embedded !== text) {
      return parseMineConnectPayload(embedded)
    }
  }

  if (text.startsWith(MINE_CONNECT_PREFIX)) {
    const rest = text.slice(MINE_CONNECT_PREFIX.length)
    try {
      const draft = parseBody(JSON.parse(rest))
      if (!draft) return { ok: false, error: 'invalid payload' }
      return { ok: true, draft, matchedText: text }
    } catch {
      return { ok: false, error: 'invalid json' }
    }
  }

  if (text.startsWith('{')) {
    try {
      const draft = parseBody(JSON.parse(text))
      if (!draft) return { ok: false, error: 'invalid payload' }
      return {
        ok: true,
        draft,
        matchedText: encodeMineConnectPayload(draft),
      }
    } catch {
      return { ok: false, error: 'invalid json' }
    }
  }

  return { ok: false, error: 'not mine connect' }
}

export function looksLikeMineConnect(raw: string): boolean {
  return parseMineConnectPayload(raw).ok
}

/**
 * Read and strip `?pocket-mine=<sepzok-mine:v1:…>` from the current URL.
 * Returns a draft when the payload is valid; otherwise null.
 */
export function consumeMineConnectQuery(
  search: string = typeof location !== 'undefined' ? location.search : '',
  replaceUrl: (href: string) => void = (href) => {
    if (typeof history !== 'undefined' && typeof location !== 'undefined') {
      history.replaceState(history.state, '', href)
    }
  },
): MineConnectDraft | null {
  const raw = String(search || '')
  const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw)
  const encoded = params.get(MINE_CONNECT_QUERY)?.trim() || ''
  if (!encoded) return null
  let text = encoded
  try {
    text = decodeURIComponent(encoded)
  } catch {
    /* keep raw */
  }
  const parsed = parseMineConnectPayload(text)
  params.delete(MINE_CONNECT_QUERY)
  const next = params.toString()
  const path =
    typeof location !== 'undefined'
      ? `${location.pathname}${next ? `?${next}` : ''}${location.hash || ''}`
      : next
        ? `?${next}`
        : '/'
  replaceUrl(path)
  return parsed.ok ? parsed.draft : null
}
