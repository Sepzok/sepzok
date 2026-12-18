/**
 * Refresh HTTP connection routes from optional agent-capabilities.json.
 * Never falls through to MCP. Keep Kotlin/Swift copies in sync.
 */
import {
  INDEX_ABSENT,
  INDEX_INVALID,
  ProviderIndexError,
  parseAgentCapabilitiesJson,
  resolveAgentIndexUrl,
} from './provider-index.mjs'

export const INDEX_FETCH_FAILED = 'index_fetch_failed'

const MAX_BYTES = 64 * 1024
const TIMEOUT_MS = 8_000

function cloneRoutes(routes) {
  return (routes || []).map((r) => ({ ...r }))
}

export function snapshotTemplateRoutes(connection) {
  if (Array.isArray(connection?.templateRoutes) && connection.templateRoutes.length) {
    return cloneRoutes(connection.templateRoutes)
  }
  return cloneRoutes(connection?.routes)
}

export function applyIndexRefresh(connection, patch) {
  const templateRoutes = snapshotTemplateRoutes(connection)
  const next = {
    ...connection,
    type: connection.type || 'http',
    templateRoutes,
    routes: cloneRoutes(patch.routes),
    indexCode: patch.code || '',
  }
  if (patch.docs !== undefined) next.agentDocs = patch.docs
  return next
}

async function readLimited(res, maxBytes) {
  const buf = Buffer.from(await res.arrayBuffer())
  const slice = buf.byteLength > maxBytes ? buf.subarray(0, maxBytes) : buf
  return new TextDecoder().decode(slice)
}

/**
 * @returns {{ ok: boolean, code: string, connection: object }}
 */
export async function refreshHttpProviderIndex(connection, options = {}) {
  const fetchFn = options.fetch || globalThis.fetch
  const templateRoutes = snapshotTemplateRoutes(connection)
  const keep = connection.routes?.length ? cloneRoutes(connection.routes) : templateRoutes

  if ((connection.type || 'http') === 'mcp') {
    return {
      ok: false,
      code: INDEX_INVALID,
      connection: applyIndexRefresh(connection, { code: INDEX_INVALID, routes: keep }),
    }
  }

  let indexUrl
  try {
    indexUrl = resolveAgentIndexUrl({
      baseUrl: connection.baseUrl,
      agentIndexUrl: connection.agentIndexUrl,
      pinned: connection.agentIndexPinned,
    })
  } catch (err) {
    const code =
      err instanceof ProviderIndexError ? err.code : INDEX_INVALID
    const routes = code === INDEX_ABSENT ? templateRoutes : keep
    return {
      ok: false,
      code,
      connection: applyIndexRefresh(connection, { code, routes, docs: [] }),
    }
  }

  let res
  try {
    res = await fetchFn(indexUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(options.timeoutMs || TIMEOUT_MS),
    })
  } catch {
    return {
      ok: false,
      code: INDEX_FETCH_FAILED,
      connection: applyIndexRefresh(connection, { code: INDEX_FETCH_FAILED, routes: keep }),
    }
  }

  if (res.status === 404) {
    return {
      ok: false,
      code: INDEX_ABSENT,
      connection: applyIndexRefresh(connection, {
        code: INDEX_ABSENT,
        routes: templateRoutes,
        docs: [],
      }),
    }
  }
  if (!res.ok) {
    return {
      ok: false,
      code: INDEX_INVALID,
      connection: applyIndexRefresh(connection, { code: INDEX_INVALID, routes: keep }),
    }
  }

  try {
    const text = await readLimited(res, options.maxBytes || MAX_BYTES)
    const table = parseAgentCapabilitiesJson(text)
    return {
      ok: true,
      code: '',
      connection: applyIndexRefresh(connection, {
        code: '',
        routes: table.routes,
        docs: table.docs,
      }),
    }
  } catch (err) {
    const code = err instanceof ProviderIndexError ? err.code : INDEX_INVALID
    return {
      ok: false,
      code,
      connection: applyIndexRefresh(connection, { code, routes: keep }),
    }
  }
}
