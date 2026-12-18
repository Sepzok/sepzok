/**
 * Parse optional provider agent-capabilities.json into gateway routes.
 * Keep in sync with src/lib/gateway/providerIndex.ts and Kotlin/Swift copies.
 */

export const INDEX_ABSENT = 'index_absent'
export const INDEX_INVALID = 'index_invalid'
export const INDEX_CROSS_ORIGIN = 'index_cross_origin'

/** HTTP index tables must not register MCP dialect invoke. */
export const HTTP_INDEX_INVOKE_STYLES = new Set([
  'json_body',
  'json_map',
  'openai_chat',
  'anthropic_messages',
])

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export class ProviderIndexError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ProviderIndexError'
    this.code = code
  }
}

export function originOf(url) {
  try {
    return new URL(url).origin
  } catch {
    return ''
  }
}

export function isSameOrigin(a, b) {
  const oa = originOf(a)
  const ob = originOf(b)
  return Boolean(oa && ob && oa === ob)
}

/**
 * Default well-known on the connection origin. Cross-origin only when the
 * template pinned the index URL at install (not a runtime guess).
 */
export function resolveAgentIndexUrl(input) {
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

function looksLikeMcpEnvelope(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false
  if (obj.jsonrpc != null) return true
  if (obj.method === 'tools/call' || obj.method === 'tools/list') return true
  if (obj.params && typeof obj.params === 'object' && obj.params.name && !obj.routes) {
    return true
  }
  if (Array.isArray(obj.tools) && !Array.isArray(obj.routes)) return true
  return false
}

function asRelativePath(raw, field) {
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

function hasUrlParam(obj) {
  return Boolean(obj && typeof obj === 'object' && !Array.isArray(obj) && Object.prototype.hasOwnProperty.call(obj, 'url'))
}

export function assertNoUrlParam(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return
  if (hasUrlParam(row)) {
    throw new ProviderIndexError(INDEX_INVALID, '禁止参数 url')
  }
  const schema = row.inputSchema
  if (schema && typeof schema === 'object' && hasUrlParam(schema.properties)) {
    throw new ProviderIndexError(INDEX_INVALID, '禁止参数 url')
  }
  if (hasUrlParam(row.jsonMap)) {
    throw new ProviderIndexError(INDEX_INVALID, '禁止参数 url')
  }
}

function parseOneRoute(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new ProviderIndexError(INDEX_INVALID, 'route 不是对象')
  }
  assertNoUrlParam(row)
  const name = String(row.name || '').trim()
  if (!name) {
    throw new ProviderIndexError(INDEX_INVALID, '缺少 name')
  }
  const invokeStyle = String(row.invokeStyle || '').trim()
  if (!invokeStyle) {
    throw new ProviderIndexError(INDEX_INVALID, `route ${name} 缺少 invokeStyle`)
  }
  if (invokeStyle === 'mcp_tools_call' || !HTTP_INDEX_INVOKE_STYLES.has(invokeStyle)) {
    throw new ProviderIndexError(INDEX_INVALID, `未知 invokeStyle：${invokeStyle}`)
  }
  const method = String(row.method || 'GET').trim().toUpperCase() || 'GET'
  const path = asRelativePath(row.path, 'path')
  const readOnly = row.readOnly === true
  let confirmRequired = row.confirmRequired === true
  if (WRITE_METHODS.has(method) && row.confirmRequired == null && !readOnly) {
    confirmRequired = true
  }
  const route = {
    name,
    method,
    path,
    readOnly,
    confirmRequired,
    invokeStyle,
    description: String(row.description || ''),
  }
  if (row.inputSchema != null) route.inputSchema = row.inputSchema
  if (row.jsonMap != null) route.jsonMap = row.jsonMap
  return route
}

function parseDocs(docs) {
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
    return {
      path: asRelativePath(row.path, `docs[${i}].path`),
      title: row.title != null ? String(row.title) : undefined,
    }
  })
}

export function parseAgentCapabilitiesJson(text) {
  let obj
  try {
    obj = JSON.parse(String(text ?? ''))
  } catch {
    throw new ProviderIndexError(INDEX_INVALID, '索引不是 JSON')
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new ProviderIndexError(INDEX_INVALID, '索引根必须是对象')
  }
  if (looksLikeMcpEnvelope(obj)) {
    throw new ProviderIndexError(INDEX_INVALID, '拒绝 MCP tools/call 信封')
  }
  if (!Array.isArray(obj.routes)) {
    throw new ProviderIndexError(INDEX_INVALID, '缺少 routes[]')
  }
  return {
    routes: obj.routes.map(parseOneRoute),
    docs: parseDocs(obj.docs),
  }
}

export function assertRegisterRoutePath(path, baseUrl) {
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
    let parsed
    try {
      parsed = new URL(raw)
    } catch {
      throw new ProviderIndexError(INDEX_INVALID, 'path 不是合法 URL')
    }
    return `${parsed.pathname}${parsed.search}` || '/'
  }
  return asRelativePath(raw, 'path')
}

export function parseRegisterRoute(row, baseUrl) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new ProviderIndexError(INDEX_INVALID, 'route 不是对象')
  }
  assertNoUrlParam(row)
  const path = assertRegisterRoutePath(row.path, baseUrl)
  return parseOneRoute({ ...row, path })
}

export { asRelativePath }
