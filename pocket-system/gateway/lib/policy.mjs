import { createHash, randomBytes } from 'node:crypto'

/** @type {Map<string, { token: string, expiresAt: number, used: boolean }>} */
const pendingTokens = new Map()

const CONFIRM_TTL_MS = 60_000

export function issueConfirmToken({ principal, connectionId, name, argsHash }) {
  const token = randomBytes(24).toString('hex')
  const key = confirmKey({ principal, connectionId, name, argsHash })
  pendingTokens.set(key, {
    token,
    expiresAt: Date.now() + CONFIRM_TTL_MS,
    used: false,
  })
  return { confirmToken: token, expiresInSec: CONFIRM_TTL_MS / 1000 }
}

export function confirmKey({ principal, connectionId, name, argsHash }) {
  return createHash('sha256')
    .update(`${principal}|${connectionId}|${name}|${argsHash}`)
    .digest('hex')
}

export function consumeConfirmToken({ principal, connectionId, name, argsHash, confirmToken }) {
  const key = confirmKey({ principal, connectionId, name, argsHash })
  const entry = pendingTokens.get(key)
  if (!entry) return false
  if (entry.used) return false
  if (Date.now() > entry.expiresAt) {
    pendingTokens.delete(key)
    return false
  }
  if (entry.token !== confirmToken) return false
  entry.used = true
  pendingTokens.delete(key)
  return true
}

export function cleanupExpiredTokens() {
  const now = Date.now()
  for (const [key, entry] of pendingTokens) {
    if (now > entry.expiresAt) pendingTokens.delete(key)
  }
}

export function findConnection(config, connectionId) {
  return config.connections.find((c) => c.id === connectionId) || null
}

export function findRoute(connection, name) {
  if (!connection?.routes) return null
  return connection.routes.find((r) => r.name === name) || null
}

export function findGrant(config, principal, connectionId, capabilityName) {
  return config.grants.find(
    (g) =>
      g.principal === principal &&
      g.connectionId === connectionId &&
      g.enabled !== false &&
      Array.isArray(g.capabilities) &&
      g.capabilities.includes(capabilityName),
  )
}

/** Settings host UI — read-only official host connections without per-app grant. */
export function hostSettingsReadOnlyBypass(principal, connectionId, route) {
  return (
    principal === 'host:settings' &&
    (connectionId === 'sepzok-speech' ||
      connectionId === 'sepzok-llm' ||
      connectionId === 'sepzok-reply') &&
    Boolean(route?.readOnly)
  )
}

/** @deprecated use hostSettingsReadOnlyBypass */
export function hostSettingsSpeechBypass(principal, connectionId, route) {
  return hostSettingsReadOnlyBypass(principal, connectionId, route)
}

export function listCapabilitiesForPrincipal(config, principal) {
  const out = []
  for (const grant of config.grants) {
    if (grant.principal !== principal || grant.enabled === false) continue
    const conn = findConnection(config, grant.connectionId)
    if (!conn || conn.enabled === false) continue
    for (const capName of grant.capabilities || []) {
      const route = findRoute(conn, capName)
      if (route) {
        out.push({
          connectionId: conn.id,
          connectionLabel: conn.label || conn.id,
          name: route.name,
          type: conn.type,
          provider: conn.provider || '',
          method: route.method,
          path: route.path,
          readOnly: Boolean(route.readOnly),
          confirmRequired: Boolean(route.confirmRequired),
          description: typeof route.description === 'string' ? route.description : '',
          inputSchema: route.inputSchema,
        })
      }
    }
  }
  return out
}

export function checkInvokePolicy(config, {
  principal,
  connectionId,
  name,
  argsHash,
  confirmToken,
  args,
}) {
  const conn = findConnection(config, connectionId)
  if (!conn) return { ok: false, code: 404, error: `未知连接：${connectionId}` }
  if (conn.enabled === false) return { ok: false, code: 403, error: `连接已禁用：${connectionId}` }

  const route = findRoute(conn, name)
  if (!route) return { ok: false, code: 404, error: `未知能力：${name}` }

  const grant = findGrant(config, principal, connectionId, name)
  if (!grant && !hostSettingsReadOnlyBypass(principal, connectionId, route)) {
    return { ok: false, code: 403, error: `未授权：${principal} → ${connectionId}.${name}` }
  }

  let forceConfirm =
    Boolean(route.confirmRequired) ||
    (!route.readOnly && route.method !== 'GET' && route.method !== 'HEAD')

  if (forceConfirm && !confirmToken) {
    return {
      ok: false,
      code: 428,
      error: '此操作需要用户确认',
      confirmRequired: true,
      confirmKey: confirmKey({ principal, connectionId, name, argsHash }),
    }
  }

  if (forceConfirm && confirmToken) {
    const valid = consumeConfirmToken({ principal, connectionId, name, argsHash, confirmToken })
    if (!valid) {
      return { ok: false, code: 403, error: '确认令牌无效或已过期' }
    }
  }

  return { ok: true, connection: conn, route }
}

export function revokePrincipalGrants(config, principal) {
  const before = config.grants.length
  config.grants = config.grants.filter((g) => g.principal !== principal)
  return before - config.grants.length
}

export function setConnectionEnabled(config, connectionId, enabled) {
  const conn = findConnection(config, connectionId)
  if (!conn) throw new Error(`未知连接：${connectionId}`)
  conn.enabled = enabled
}

export function upsertGrant(config, grant) {
  const idx = config.grants.findIndex(
    (g) => g.principal === grant.principal && g.connectionId === grant.connectionId,
  )
  if (idx >= 0) {
    config.grants[idx] = { ...config.grants[idx], ...grant }
  } else {
    config.grants.push(grant)
  }
}

export function hasConnectionGrant(config, principal, connectionId) {
  return config.grants.some(
    (g) =>
      g.principal === principal &&
      g.connectionId === connectionId &&
      g.enabled !== false,
  )
}

export function expandGrantCapabilities(config, principal, connectionId, names) {
  const grant = config.grants.find(
    (g) =>
      g.principal === principal &&
      g.connectionId === connectionId &&
      g.enabled !== false,
  )
  if (!grant) return false
  const set = new Set(grant.capabilities || [])
  for (const name of names || []) {
    if (name) set.add(name)
  }
  grant.capabilities = [...set]
  return true
}

export function upsertConnection(config, connection) {
  if (!connection?.id || typeof connection.id !== 'string') {
    throw new Error('连接需要非空 id')
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(connection.id)) {
    throw new Error('连接 id 非法（字母数字开头，最长 64）')
  }
  const idx = config.connections.findIndex((c) => c.id === connection.id)
  const prev = idx >= 0 ? config.connections[idx] : null
  const routes = Array.isArray(connection.routes) ? connection.routes : prev?.routes || []
  const templateRoutes =
    Array.isArray(connection.templateRoutes) && connection.templateRoutes.length
      ? connection.templateRoutes
      : prev?.templateRoutes?.length
        ? prev.templateRoutes
        : routes
  const next = {
    id: connection.id,
    type: connection.type || 'http',
    provider: connection.provider || 'http',
    enabled: connection.enabled !== false,
    label: connection.label || connection.id,
    baseUrl: connection.baseUrl || '',
    defaultModel: connection.defaultModel || '',
    credentialRef: connection.credentialRef || '',
    agentIndexUrl:
      connection.agentIndexUrl != null
        ? connection.agentIndexUrl
        : prev?.agentIndexUrl || '',
    agentIndexPinned: Boolean(
      connection.agentIndexPinned != null
        ? connection.agentIndexPinned
        : prev?.agentIndexPinned,
    ),
    templateRoutes,
    indexCode: connection.indexCode != null ? connection.indexCode : prev?.indexCode || '',
    agentDocs: Array.isArray(connection.agentDocs)
      ? connection.agentDocs
      : prev?.agentDocs || [],
    routes,
  }
  if (idx >= 0) {
    config.connections[idx] = { ...config.connections[idx], ...next }
  } else {
    config.connections.push(next)
  }
  return next
}

export function deleteConnection(config, connectionId) {
  const before = config.connections.length
  config.connections = config.connections.filter((c) => c.id !== connectionId)
  const removedConn = before - config.connections.length
  const beforeGrants = config.grants.length
  config.grants = config.grants.filter((g) => g.connectionId !== connectionId)
  return {
    removedConnections: removedConn,
    removedGrants: beforeGrants - config.grants.length,
  }
}
