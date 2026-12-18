/**
 * phone_host for sepzok.workspace — forwards to Host loopback DeepSeek bridge.
 * Does not run agent-loop or call model APIs in the saas worker.
 */

const DEFAULT_BRIDGE = 'http://127.0.0.1:38474'

function bridgeOrigin() {
  const raw = String(
    process.env.SEPZOK_WORKSPACE_BRIDGE_URL ||
      process.env.DSH_WORKSPACE_BRIDGE_URL ||
      DEFAULT_BRIDGE,
  )
    .trim()
    .replace(/\/+$/, '')
  return raw || DEFAULT_BRIDGE
}

/**
 * @param {string} path
 * @param {RequestInit} [init]
 */
async function bridgeFetch(path, init) {
  const origin = bridgeOrigin()
  const res = await fetch(`${origin}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init && init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init && init.headers ? init.headers : {}),
    },
    signal: AbortSignal.timeout(30_000),
  })
  const text = await res.text()
  let body = {}
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    body = { message: text }
  }
  if (!res.ok) {
    const err = new Error(
      String(
        /** @type {{ error?: string, message?: string }} */ (body).error ||
          /** @type {{ message?: string }} */ (body).message ||
          `workspace_bridge_${res.status}`,
      ),
    )
    // @ts-expect-error attach
    err.status = res.status
    // @ts-expect-error attach
    err.detail = body
    throw err
  }
  return body && typeof body === 'object' ? body : {}
}

/**
 * session-data returns `{ space: { path } }` (nested). Flat `{ path }` still accepted.
 * @param {unknown} j
 * @returns {string}
 */
export function pathFromSpacePayload(j) {
  const nested =
    j && typeof j === 'object' && !Array.isArray(j) && 'space' in j
      ? /** @type {{ space?: unknown }} */ (j).space
      : null
  const row =
    nested && typeof nested === 'object' && !Array.isArray(nested)
      ? /** @type {Record<string, unknown>} */ (nested)
      : j && typeof j === 'object' && !Array.isArray(j)
        ? /** @type {Record<string, unknown>} */ (j)
        : null
  return String(
    (row && (row.path || row.cwd || row.root)) || '',
  ).trim()
}

/**
 * Resolve space path from session-data (never trust client-forged cwd).
 * @param {string} spaceId
 */
async function resolveSpaceCwd(spaceId) {
  const base = String(
    process.env.RECORD_STORE_URL || 'http://127.0.0.1:4531',
  )
    .trim()
    .replace(/\/+$/, '')
  const res = await fetch(`${base}/v1/spaces/${encodeURIComponent(spaceId)}`, {
    headers: {
      Accept: 'application/json',
      'x-space-id': spaceId,
      'x-user-id': 'admin',
      'x-user-groups': 'base.group_system,base.group_user',
    },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null)
  if (!res || !res.ok) {
    throw Object.assign(new Error('space_path_unavailable'), { status: 503 })
  }
  const j = await res.json()
  const path = pathFromSpacePayload(j)
  if (!path) {
    throw Object.assign(new Error('space_path_empty'), { status: 409 })
  }
  return path
}

export function ready() {
  return fetch(`${bridgeOrigin()}/health`, {
    signal: AbortSignal.timeout(2000),
  })
    .then((r) => r.ok)
    .catch(() => false)
}

export function descriptor() {
  return {
    pollMethod: 'state',
    pollMs: 1200,
    ensureMethod: 'ensure',
    askMethod: 'ask',
    pendingMethod: 'pending',
    resolveMethod: 'resolve',
    cancelMethod: 'cancel',
    filesMethod: 'files',
    assetMethod: 'asset',
    materialMethod: 'material',
    commands: [],
  }
}

/**
 * @param {string} method
 * @param {Record<string, unknown>} body
 */
export async function rpc(method, body = {}) {
  const m = String(method || '').trim()
  const b = body && typeof body === 'object' ? body : {}
  const spaceId = String(b.spaceId || process.env.SEPZOK_DSH_SPACE_ID || '').trim()
  /** Scope conversation key (menu/folder). Same session across operators. */
  const bindKey = String(b.bindKey || b.scopeKey || '').trim()
  /** Real space id stays on the data calls. Menu identity is bindKey, not the space id. */
  const scopeId = bindKey || spaceId

  if (m === 'health') {
    return bridgeFetch('/health')
  }

  if (m === 'ensure') {
    if (!spaceId) {
      const err = new Error('spaceId required')
      // @ts-expect-error
      err.status = 400
      throw err
    }
    const cwd = await resolveSpaceCwd(spaceId)
    // Ignore client cwd — only space path on the node
    const ensured = await bridgeFetch('/v1/ensure', {
      method: 'POST',
      body: JSON.stringify({ spaceId, cwd, bindKey: bindKey || undefined }),
    })
    return {
      ...ensured,
      bindKey: bindKey || spaceId,
      spaceId,
      scopeId,
    }
  }

  if (m === 'ask' || m === 'turn.start' || m === 'turn') {
    if (!spaceId) {
      const err = new Error('spaceId required')
      // @ts-expect-error
      err.status = 400
      throw err
    }
    const prompt = String(b.text || b.prompt || b.message || '').trim()
    if (!prompt) {
      const err = new Error('prompt_required')
      // @ts-expect-error
      err.status = 400
      throw err
    }
    const cwd = await resolveSpaceCwd(spaceId)
    await bridgeFetch('/v1/ensure', {
      method: 'POST',
      body: JSON.stringify({ spaceId, cwd, bindKey: bindKey || undefined }),
    })
    const started = await bridgeFetch('/v1/turns', {
      method: 'POST',
      body: JSON.stringify({
        spaceId,
        prompt,
        cwd,
        bindKey: bindKey || undefined,
      }),
    })
    return {
      ...started,
      bindKey: bindKey || spaceId,
      spaceId,
      sessionId: started.sessionId || started.turn?.sessionId,
    }
  }

  if (m === 'history') {
    if (!spaceId) {
      const err = new Error('spaceId required')
      // @ts-expect-error
      err.status = 400
      throw err
    }
    if (!bindKey) {
      const err = new Error('bindKey required')
      // @ts-expect-error
      err.status = 400
      throw err
    }
    const q = new URLSearchParams()
    q.set('spaceId', spaceId)
    q.set('bindKey', bindKey)
    if (b.before != null && String(b.before).trim() !== '') {
      q.set('before', String(b.before))
    }
    return bridgeFetch(`/v1/history?${q.toString()}`)
  }

  if (m === 'state' || m === 'turn.poll' || m === 'turn.state') {
    const turnId = String(b.turnId || '').trim()
    const q = new URLSearchParams()
    if (scopeId) q.set('spaceId', scopeId)
    if (turnId) q.set('turnId', turnId)
    if (turnId) {
      return bridgeFetch(`/v1/turns/${encodeURIComponent(turnId)}`)
    }
    return bridgeFetch(`/v1/state?${q.toString()}`)
  }

  if (m === 'pending') {
    const turnId = String(b.turnId || '').trim()
    const q = turnId ? `?turnId=${encodeURIComponent(turnId)}` : ''
    return bridgeFetch(`/v1/pending${q}`)
  }

  if (m === 'resolve') {
    return bridgeFetch('/v1/resolve', {
      method: 'POST',
      body: JSON.stringify({
        requestId: b.requestId,
        outcome: b.outcome || b.decision,
      }),
    })
  }

  if (m === 'files') {
    const turnId = String(b.turnId || '').trim()
    const q = new URLSearchParams()
    if (scopeId) q.set('spaceId', scopeId)
    if (turnId) q.set('turnId', turnId)
    return bridgeFetch(`/v1/files?${q.toString()}`)
  }

  if (m === 'asset') {
    if (!spaceId) {
      const err = new Error('spaceId required')
      // @ts-expect-error
      err.status = 400
      throw err
    }
    const pathname = String(b.pathname || b.path || '').trim()
    const q = new URLSearchParams()
    q.set('spaceId', spaceId)
    q.set('pathname', pathname)
    return bridgeFetch(`/v1/asset?${q.toString()}`)
  }

  if (m === 'material') {
    const turnId = String(b.turnId || '').trim()
    if (!spaceId && !turnId) {
      const err = new Error('spaceId required')
      // @ts-expect-error
      err.status = 400
      throw err
    }
    return bridgeFetch('/v1/material', {
      method: 'POST',
      body: JSON.stringify({
        spaceId,
        turnId: b.turnId,
        requestId: b.requestId,
        pathname: b.pathname || b.path,
        base64: b.base64,
        contentType: b.contentType,
      }),
    })
  }

  if (m === 'cancel') {
    const turnId = String(b.turnId || '').trim()
    if (!turnId) {
      const err = new Error('turnId required')
      // @ts-expect-error
      err.status = 400
      throw err
    }
    return bridgeFetch(`/v1/turns/${encodeURIComponent(turnId)}/cancel`, {
      method: 'POST',
      body: '{}',
    })
  }

  const err = new Error(`unknown_method:${m}`)
  // @ts-expect-error
  err.status = 400
  throw err
}
