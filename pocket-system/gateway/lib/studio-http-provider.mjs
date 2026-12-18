/**
 * Studio read_provider_docs / register_http_routes helpers.
 * Keep Kotlin/Swift copies in sync. Never falls through to MCP or generic fetch.
 */
import {
  INDEX_INVALID,
  ProviderIndexError,
  asRelativePath,
  originOf,
  parseRegisterRoute,
} from './provider-index.mjs'

export const DOCS_FETCH_FAILED = 'docs_fetch_failed'
export const DOCS_NONE = 'docs_none'

const MAX_DOC_BYTES = 32 * 1024
const TIMEOUT_MS = 8_000
const NO_DOCS_MESSAGE =
  '无提供方说明书。请用 list_capabilities 里该连接的 schema 调用；不要因此判断连接失败。'

function cloneRoutes(routes) {
  return (routes || []).map((r) => ({ ...r }))
}

export function docsOrigin(connection) {
  const indexUrl = String(connection?.agentIndexUrl || '').trim()
  if (indexUrl) {
    const origin = originOf(indexUrl)
    if (origin) return origin
  }
  return originOf(connection?.baseUrl || '')
}

export function declaredProviderDocs(connection) {
  const docs = Array.isArray(connection?.agentDocs) ? connection.agentDocs : []
  return docs
    .map((row) => {
      if (typeof row === 'string') return { path: row, title: '' }
      if (!row || typeof row !== 'object') return null
      return {
        path: String(row.path || ''),
        title: row.title != null ? String(row.title) : '',
      }
    })
    .filter(Boolean)
}

async function readLimited(res, maxBytes) {
  const buf = Buffer.from(await res.arrayBuffer())
  const truncated = buf.byteLength > maxBytes
  const slice = truncated ? buf.subarray(0, maxBytes) : buf
  return { text: new TextDecoder().decode(slice), truncated }
}

/**
 * @returns {{
 *   ok: boolean,
 *   empty: boolean,
 *   code: string,
 *   message: string,
 *   docs: { path: string, title?: string, text: string, truncated: boolean }[],
 * }}
 */
export async function readHttpProviderDocs(connection, options = {}) {
  if ((connection?.type || 'http') === 'mcp') {
    return {
      ok: false,
      empty: true,
      code: INDEX_INVALID,
      message: '仅 HTTP 连接可读取提供方说明书',
      docs: [],
    }
  }
  const declared = declaredProviderDocs(connection)
  if (!declared.length) {
    return {
      ok: true,
      empty: true,
      code: DOCS_NONE,
      message: NO_DOCS_MESSAGE,
      docs: [],
    }
  }
  const origin = docsOrigin(connection)
  if (!origin) {
    return {
      ok: false,
      empty: true,
      code: INDEX_INVALID,
      message: '连接缺少可解析的说明书源',
      docs: [],
    }
  }
  const fetchFn = options.fetch || globalThis.fetch
  const maxBytes = options.maxBytes || MAX_DOC_BYTES
  const out = []
  for (const doc of declared) {
    let rel
    try {
      rel = asRelativePath(doc.path, 'docs.path')
    } catch (err) {
      const message = err instanceof ProviderIndexError ? err.message : '说明书路径非法'
      return {
        ok: false,
        empty: false,
        code: INDEX_INVALID,
        message,
        docs: [],
      }
    }
    let res
    try {
      res = await fetchFn(`${origin}${rel}`, {
        method: 'GET',
        signal: AbortSignal.timeout(options.timeoutMs || TIMEOUT_MS),
      })
    } catch {
      return {
        ok: false,
        empty: false,
        code: DOCS_FETCH_FAILED,
        message: `无法读取说明书 ${rel}`,
        docs: [],
      }
    }
    if (res.status === 404) {
      continue
    }
    if (!res.ok) {
      return {
        ok: false,
        empty: false,
        code: DOCS_FETCH_FAILED,
        message: `说明书 ${rel} 返回 HTTP ${res.status}`,
        docs: [],
      }
    }
    const { text, truncated } = await readLimited(res, maxBytes)
    out.push({
      path: rel,
      title: doc.title || '',
      text,
      truncated,
    })
  }
  if (!out.length) {
    return {
      ok: true,
      empty: true,
      code: DOCS_NONE,
      message: NO_DOCS_MESSAGE,
      docs: [],
    }
  }
  return { ok: true, empty: false, code: '', message: '', docs: out }
}

export function registerHttpProviderRoutes(connection, routes, options = {}) {
  if ((connection?.type || 'http') === 'mcp') {
    return {
      ok: false,
      code: INDEX_INVALID,
      error: '仅 HTTP 连接可登记路由',
      connection,
      names: [],
    }
  }
  if (!Array.isArray(routes) || !routes.length) {
    return {
      ok: false,
      code: INDEX_INVALID,
      error: '需要 routes[]',
      connection,
      names: [],
    }
  }
  let parsed
  try {
    parsed = routes.map((row) => parseRegisterRoute(row, connection.baseUrl || ''))
  } catch (err) {
    const code = err instanceof ProviderIndexError ? err.code : INDEX_INVALID
    return {
      ok: false,
      code,
      error: err instanceof Error ? err.message : String(err),
      connection,
      names: [],
    }
  }
  const byName = new Map(cloneRoutes(connection.routes).map((r) => [r.name, r]))
  for (const route of parsed) byName.set(route.name, route)
  const nextRoutes = [...byName.values()]
  const names = parsed.map((r) => r.name)
  return {
    ok: true,
    code: '',
    error: '',
    names,
    connection: {
      ...connection,
      type: connection.type || 'http',
      routes: nextRoutes,
    },
    grantNames: names,
    principal: options.principal || 'agent',
  }
}

export function expandGrantCapabilities(grants, principal, connectionId, names) {
  const grant = (grants || []).find(
    (g) =>
      g.principal === principal &&
      g.connectionId === connectionId &&
      g.enabled !== false,
  )
  if (!grant) return { ok: false, grant: null }
  const set = new Set(grant.capabilities || [])
  for (const name of names || []) {
    if (name) set.add(name)
  }
  grant.capabilities = [...set]
  return { ok: true, grant }
}
