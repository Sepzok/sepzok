/**
 * Shared HTTP JSON gateway install payload (text + QR).
 * Spec: docs/HTTP_GATEWAY_SHARE.md
 */
import type { GatewayRouteInfo } from './types.ts'

export const HTTP_GATEWAY_SHARE_PREFIX = 'sepzok-http-gateway:v1:'
export const HTTP_GATEWAY_SHARE_VERSION = 'v1' as const

const ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/

export type HttpGatewayShareAuth =
  | { type: 'bearer'; token: string }
  | { type: 'headers'; headers: Record<string, string> }

export interface HttpGatewayShareDraft {
  id?: string
  label?: string
  baseUrl: string
  auth?: HttpGatewayShareAuth
  routes?: GatewayRouteInfo[]
  agentIndexUrl?: string
  agentIndexPinned?: boolean
  /** Human hint from Agent tool (not part of share format). */
  hint?: string
}

export type ParseHttpGatewayShareResult =
  | { ok: true; draft: HttpGatewayShareDraft; matchedText: string }
  | { ok: false; error: string }

function isHttpUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

function asStringRecord(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (!k.trim()) continue
    if (v == null) continue
    out[k] = String(v)
  }
  return out
}

function parseAuth(raw: unknown): HttpGatewayShareAuth | undefined | 'invalid' {
  if (raw == null) return undefined
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'invalid'
  const o = raw as Record<string, unknown>
  const type = typeof o.type === 'string' ? o.type.trim() : ''
  if (type === 'bearer') {
    const token = typeof o.token === 'string' ? o.token.trim() : ''
    if (!token) return 'invalid'
    return { type: 'bearer', token }
  }
  if (type === 'headers') {
    const headers = asStringRecord(o.headers)
    if (!headers || !Object.keys(headers).length) return 'invalid'
    return { type: 'headers', headers }
  }
  return 'invalid'
}

function parseRoutes(raw: unknown): GatewayRouteInfo[] | undefined | 'invalid' {
  if (raw == null) return undefined
  if (!Array.isArray(raw) || raw.length === 0) return 'invalid'
  const routes: GatewayRouteInfo[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return 'invalid'
    const r = item as Record<string, unknown>
    const name = typeof r.name === 'string' ? r.name.trim() : ''
    if (!name) return 'invalid'
    const route: GatewayRouteInfo = { name }
    if (typeof r.method === 'string' && r.method.trim()) {
      route.method = r.method.trim().toUpperCase()
    }
    if (typeof r.path === 'string' && r.path.trim()) {
      const path = r.path.trim()
      if (path.startsWith('http:') || path.startsWith('https:')) return 'invalid'
      route.path = path
    }
    if (typeof r.readOnly === 'boolean') route.readOnly = r.readOnly
    if (typeof r.confirmRequired === 'boolean') {
      route.confirmRequired = r.confirmRequired
    }
    if (typeof r.invokeStyle === 'string' && r.invokeStyle.trim()) {
      route.invokeStyle = r.invokeStyle.trim()
    }
    if (typeof r.description === 'string') route.description = r.description
    if (r.jsonMap && typeof r.jsonMap === 'object' && !Array.isArray(r.jsonMap)) {
      route.jsonMap = r.jsonMap as GatewayRouteInfo['jsonMap']
    }
    if (r.inputSchema !== undefined) route.inputSchema = r.inputSchema
    routes.push(route)
  }
  return routes
}

function sameOrigin(baseUrl: string, indexUrl: string): boolean {
  try {
    return new URL(baseUrl).origin === new URL(indexUrl).origin
  } catch {
    return false
  }
}

function draftFromObject(
  root: Record<string, unknown>,
  matchedText: string,
): ParseHttpGatewayShareResult {
  if ('mcpServers' in root || 'servers' in root) {
    return { ok: false, error: 'http_gateway_share_not_mcp' }
  }
  if (root.command != null || root.args != null) {
    return { ok: false, error: 'http_gateway_share_not_stdio' }
  }
  if (root.db != null || root.uid != null) {
    return { ok: false, error: 'http_gateway_share_invalid_fields' }
  }

  const version = root.sepzokHttpGateway
  if (version !== HTTP_GATEWAY_SHARE_VERSION) {
    return { ok: false, error: 'http_gateway_share_bad_version' }
  }

  const baseUrlRaw =
    (typeof root.baseUrl === 'string' && root.baseUrl.trim()) ||
    (typeof root.url === 'string' && root.url.trim()) ||
    ''
  if (!baseUrlRaw || !isHttpUrl(baseUrlRaw)) {
    return { ok: false, error: 'http_gateway_share_bad_base_url' }
  }
  const baseUrl = baseUrlRaw.replace(/\/$/, '')

  let id: string | undefined
  if (typeof root.id === 'string' && root.id.trim()) {
    id = root.id.trim()
    if (!ID_RE.test(id)) {
      return { ok: false, error: 'http_gateway_share_bad_id' }
    }
  }

  const label =
    typeof root.label === 'string' && root.label.trim()
      ? root.label.trim()
      : undefined

  const auth = parseAuth(root.auth)
  if (auth === 'invalid') {
    return { ok: false, error: 'http_gateway_share_bad_auth' }
  }

  const routes = parseRoutes(root.routes)
  if (routes === 'invalid') {
    return { ok: false, error: 'http_gateway_share_bad_routes' }
  }

  let agentIndexUrl: string | undefined
  let agentIndexPinned: boolean | undefined
  if (typeof root.agentIndexUrl === 'string' && root.agentIndexUrl.trim()) {
    const indexUrl = root.agentIndexUrl.trim()
    if (!isHttpUrl(indexUrl)) {
      return { ok: false, error: 'http_gateway_share_bad_index_url' }
    }
    const pinned = root.agentIndexPinned === true
    if (!sameOrigin(baseUrl, indexUrl) && !pinned) {
      return { ok: false, error: 'http_gateway_share_index_cross_origin' }
    }
    agentIndexUrl = indexUrl
    agentIndexPinned = pinned || sameOrigin(baseUrl, indexUrl)
  }

  const draft: HttpGatewayShareDraft = {
    baseUrl,
    ...(id ? { id } : {}),
    ...(label ? { label } : {}),
    ...(auth ? { auth } : {}),
    ...(routes ? { routes } : {}),
    ...(agentIndexUrl ? { agentIndexUrl, agentIndexPinned } : {}),
  }
  return { ok: true, draft, matchedText }
}

/**
 * Parse a full share string (prefix JSON or bare JSON with sepzokHttpGateway).
 */
export function parseHttpGatewayShare(raw: string): ParseHttpGatewayShareResult {
  const text = String(raw || '').trim()
  if (!text) return { ok: false, error: 'http_gateway_share_empty' }

  let jsonText = text
  if (text.startsWith(HTTP_GATEWAY_SHARE_PREFIX)) {
    jsonText = text.slice(HTTP_GATEWAY_SHARE_PREFIX.length).trim()
  }

  let root: unknown
  try {
    root = JSON.parse(jsonText)
  } catch {
    return { ok: false, error: 'http_gateway_share_invalid_json' }
  }
  if (!root || typeof root !== 'object' || Array.isArray(root)) {
    return { ok: false, error: 'http_gateway_share_not_object' }
  }
  const obj = root as Record<string, unknown>
  if (
    !text.startsWith(HTTP_GATEWAY_SHARE_PREFIX) &&
    obj.sepzokHttpGateway !== HTTP_GATEWAY_SHARE_VERSION
  ) {
    return { ok: false, error: 'http_gateway_share_not_marked' }
  }
  if (obj.sepzokHttpGateway == null && text.startsWith(HTTP_GATEWAY_SHARE_PREFIX)) {
    obj.sepzokHttpGateway = HTTP_GATEWAY_SHARE_VERSION
  }
  return draftFromObject(obj, text)
}

/**
 * Find a gateway share payload inside free-form composer text.
 * Prefers an explicit prefix match; else a JSON object containing sepzokHttpGateway.
 */
export function extractHttpGatewayShare(text: string): ParseHttpGatewayShareResult | null {
  const raw = String(text || '')
  if (!raw.trim()) return null

  const prefixIdx = raw.indexOf(HTTP_GATEWAY_SHARE_PREFIX)
  if (prefixIdx >= 0) {
    const fromPrefix = raw.slice(prefixIdx)
    // Take from prefix to end of first JSON object after prefix
    const after = fromPrefix.slice(HTTP_GATEWAY_SHARE_PREFIX.length)
    const jsonSlice = sliceFirstJsonValue(after)
    if (jsonSlice) {
      const matched = HTTP_GATEWAY_SHARE_PREFIX + jsonSlice
      const parsed = parseHttpGatewayShare(matched)
      if (parsed.ok) return parsed
    }
    const whole = parseHttpGatewayShare(fromPrefix.trim())
    if (whole.ok) return whole
  }

  if (!raw.includes('sepzokHttpGateway')) return null
  const jsonSlice = findJsonObjectContaining(raw, 'sepzokHttpGateway')
  if (!jsonSlice) return null
  const parsed = parseHttpGatewayShare(jsonSlice)
  return parsed.ok ? parsed : null
}

function sliceFirstJsonValue(afterPrefix: string): string | null {
  const start = afterPrefix.search(/\S/)
  if (start < 0) return null
  const s = afterPrefix.slice(start)
  if (!s.startsWith('{')) return null
  let depth = 0
  let inString = false
  let escape = false
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (inString) {
      if (escape) {
        escape = false
        continue
      }
      if (ch === '\\') {
        escape = true
        continue
      }
      if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      inString = true
      continue
    }
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return s.slice(0, i + 1)
    }
  }
  return null
}

function findJsonObjectContaining(text: string, marker: string): string | null {
  const markerIdx = text.indexOf(marker)
  if (markerIdx < 0) return null
  let start = markerIdx
  while (start >= 0 && text[start] !== '{') start--
  if (start < 0) return null
  const slice = sliceFirstJsonValue(text.slice(start))
  return slice
}

/** Serialize to prefix form (QR / paste). */
export function serializeHttpGatewayShare(
  draft: HttpGatewayShareDraft,
  style: 'prefix' | 'json' = 'prefix',
): string {
  const body: Record<string, unknown> = {
    sepzokHttpGateway: HTTP_GATEWAY_SHARE_VERSION,
    baseUrl: draft.baseUrl.replace(/\/$/, ''),
  }
  if (draft.id) body.id = draft.id
  if (draft.label) body.label = draft.label
  if (draft.auth) body.auth = draft.auth
  if (draft.routes?.length) body.routes = draft.routes
  if (draft.agentIndexUrl) {
    body.agentIndexUrl = draft.agentIndexUrl
    if (draft.agentIndexPinned) body.agentIndexPinned = true
  }
  const json = JSON.stringify(body)
  return style === 'json' ? json : HTTP_GATEWAY_SHARE_PREFIX + json
}

/** Strip a matched share payload from composer text. */
export function stripHttpGatewayShare(text: string, matchedText: string): string {
  if (!matchedText) return text
  const idx = text.indexOf(matchedText)
  if (idx < 0) return text.trim()
  return (text.slice(0, idx) + text.slice(idx + matchedText.length))
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function isHttpGatewayShareId(id: string): boolean {
  return ID_RE.test(id)
}
