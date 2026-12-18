/**
 * Parse optional provider agent-capabilities.json into gateway routes.
 * Keep in sync with gateway/lib/provider-index.mjs and Kotlin/Swift copies.
 */

import { isSameOrigin, originOf } from '../origin.ts'

export { isSameOrigin, originOf }

export const INDEX_ABSENT = 'index_absent'
export const INDEX_INVALID = 'index_invalid'
export const INDEX_CROSS_ORIGIN = 'index_cross_origin'

export const HTTP_INDEX_INVOKE_STYLES = new Set([
  'json_body',
  'json_map',
  'openai_chat',
  'anthropic_messages',
])

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export class ProviderIndexError extends Error {
  readonly code: typeof INDEX_ABSENT | typeof INDEX_INVALID | typeof INDEX_CROSS_ORIGIN

  constructor(
    code: typeof INDEX_ABSENT | typeof INDEX_INVALID | typeof INDEX_CROSS_ORIGIN,
    message: string,
  ) {
    super(message)
    this.name = 'ProviderIndexError'
    this.code = code
  }
}

export type ProviderIndexDoc = { path: string; title?: string }

export type ProviderIndexRoute = {
  name: string
  method: string
  path: string
  readOnly: boolean
  confirmRequired: boolean
  invokeStyle: string
  description: string
  inputSchema?: unknown
  jsonMap?: unknown
}

export type ProviderIndexTable = {
  routes: ProviderIndexRoute[]
  docs: ProviderIndexDoc[]
}

export function resolveAgentIndexUrl(input: {
  baseUrl?: string
  agentIndexUrl?: string
  pinned?: boolean
}): string {
  const baseUrl = String(input?.baseUrl || '').trim()
  const pinned = Boolean(input?.pinned)
  const explicit = String(input?.agentIndexUrl || '').trim()
  if (explicit) {
    if (!originOf(explicit)) {
      throw new ProviderIndexError(INDEX_INVALID, 'agentIndexUrl 不是合法 URL')
    }
    if (!pinned && baseUrl && !isSameOrigin(explicit, baseUrl)) {
      throw new ProviderIndexError(INDEX_CROSS_ORIGIN, '未钉死的跨源索引 URL')
    }
    return explicit
  }
  const origin = originOf(baseUrl)
  if (!origin) {
    throw new ProviderIndexError(INDEX_ABSENT, '无索引 URL')
  }
  return `${origin}/.well-known/agent-capabilities.json`
}

function looksLikeMcpEnvelope(obj: Record<string, unknown>): boolean {
  if (obj.jsonrpc != null) return true
  if (obj.method === 'tools/call' || obj.method === 'tools/list') return true
  const params = obj.params
  if (
    params &&
    typeof params === 'object' &&
    !Array.isArray(params) &&
    'name' in params &&
    !obj.routes
  ) {
    return true
  }
  if (Array.isArray(obj.tools) && !Array.isArray(obj.routes)) return true
  return false
}

function asRelativePath(raw: unknown, field: string): string {
  const path = String(raw || '').trim()
  if (!path) {
    throw new ProviderIndexError(INDEX_INVALID, `缺少 ${field}`)
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('//')) {
    throw new ProviderIndexError(INDEX_INVALID, `${field} 必须是相对路径`)
  }
  if (!path.startsWith('/')) {
    throw new ProviderIndexError(INDEX_INVALID, `${field} 须以 / 开头`)
  }
  return path
}

function hasUrlParam(obj: unknown): boolean {
  return Boolean(
    obj &&
      typeof obj === 'object' &&
      !Array.isArray(obj) &&
      Object.prototype.hasOwnProperty.call(obj, 'url'),
  )
}

export function assertNoUrlParam(row: unknown): void {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return
  const rec = row as Record<string, unknown>
  if (hasUrlParam(rec)) {
    throw new ProviderIndexError(INDEX_INVALID, '禁止参数 url')
  }
  const schema = rec.inputSchema
  if (
    schema &&
    typeof schema === 'object' &&
    !Array.isArray(schema) &&
    hasUrlParam((schema as Record<string, unknown>).properties)
  ) {
    throw new ProviderIndexError(INDEX_INVALID, '禁止参数 url')
  }
  if (hasUrlParam(rec.jsonMap)) {
    throw new ProviderIndexError(INDEX_INVALID, '禁止参数 url')
  }
}

function parseOneRoute(row: unknown): ProviderIndexRoute {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new ProviderIndexError(INDEX_INVALID, 'route 不是对象')
  }
  assertNoUrlParam(row)
  const rec = row as Record<string, unknown>
  const name = String(rec.name || '').trim()
  if (!name) {
    throw new ProviderIndexError(INDEX_INVALID, '缺少 name')
  }
  const invokeStyle = String(rec.invokeStyle || '').trim()
  if (!invokeStyle) {
    throw new ProviderIndexError(INDEX_INVALID, `route ${name} 缺少 invokeStyle`)
  }
  if (invokeStyle === 'mcp_tools_call' || !HTTP_INDEX_INVOKE_STYLES.has(invokeStyle)) {
    throw new ProviderIndexError(INDEX_INVALID, `未知 invokeStyle：${invokeStyle}`)
  }
  const method = String(rec.method || 'GET').trim().toUpperCase() || 'GET'
  const path = asRelativePath(rec.path, 'path')
  const readOnly = rec.readOnly === true
  let confirmRequired = rec.confirmRequired === true
  if (WRITE_METHODS.has(method) && rec.confirmRequired == null && !readOnly) {
    confirmRequired = true
  }
  const route: ProviderIndexRoute = {
    name,
    method,
    path,
    readOnly,
    confirmRequired,
    invokeStyle,
    description: String(rec.description || ''),
  }
  if (rec.inputSchema != null) route.inputSchema = rec.inputSchema
  if (rec.jsonMap != null) route.jsonMap = rec.jsonMap
  return route
}

function parseDocs(docs: unknown): ProviderIndexDoc[] {
  if (docs == null) return []
  if (!Array.isArray(docs)) {
    throw new ProviderIndexError(INDEX_INVALID, 'docs 必须是数组')
  }
  return docs.map((row, i) => {
    if (typeof row === 'string') {
      return { path: asRelativePath(row, `docs[${i}]`) }
    }
    if (!row || typeof row !== 'object') {
      throw new ProviderIndexError(INDEX_INVALID, `docs[${i}] 非法`)
    }
    const rec = row as Record<string, unknown>
    return {
      path: asRelativePath(rec.path, `docs[${i}].path`),
      title: rec.title != null ? String(rec.title) : undefined,
    }
  })
}

export function parseAgentCapabilitiesJson(text: string): ProviderIndexTable {
  let obj: unknown
  try {
    obj = JSON.parse(String(text ?? ''))
  } catch {
    throw new ProviderIndexError(INDEX_INVALID, '索引不是 JSON')
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new ProviderIndexError(INDEX_INVALID, '索引根必须是对象')
  }
  const rec = obj as Record<string, unknown>
  if (looksLikeMcpEnvelope(rec)) {
    throw new ProviderIndexError(INDEX_INVALID, '拒绝 MCP tools/call 信封')
  }
  if (!Array.isArray(rec.routes)) {
    throw new ProviderIndexError(INDEX_INVALID, '缺少 routes[]')
  }
  return {
    routes: rec.routes.map(parseOneRoute),
    docs: parseDocs(rec.docs),
  }
}

export function assertRegisterRoutePath(path: string, baseUrl: string): string {
  const origin = originOf(baseUrl)
  if (!origin) {
    throw new ProviderIndexError(INDEX_INVALID, '连接缺少 baseUrl')
  }
  const raw = String(path || '').trim()
  if (!raw) {
    throw new ProviderIndexError(INDEX_INVALID, '缺少 path')
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) {
    if (!isSameOrigin(raw, baseUrl)) {
      throw new ProviderIndexError(INDEX_CROSS_ORIGIN, 'path 必须与连接同源')
    }
    let parsed: URL
    try {
      parsed = new URL(raw)
    } catch {
      throw new ProviderIndexError(INDEX_INVALID, 'path 不是合法 URL')
    }
    return `${parsed.pathname}${parsed.search}` || '/'
  }
  return asRelativePath(raw, 'path')
}

export function parseRegisterRoute(row: unknown, baseUrl: string): ProviderIndexRoute {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new ProviderIndexError(INDEX_INVALID, 'route 不是对象')
  }
  assertNoUrlParam(row)
  const rec = row as Record<string, unknown>
  const path = assertRegisterRoutePath(String(rec.path ?? ''), baseUrl)
  return parseOneRoute({ ...rec, path })
}

export { asRelativePath }
