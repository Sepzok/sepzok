#!/usr/bin/env node
import { devOrigin, allowDevRequest } from './lib/dev-origin.mjs'
import { timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { appendAudit } from './lib/audit.mjs'
import {
  hashArgs,
  loadConfig,
  loadCredentials,
  loadOrCreateSessionSecret,
  saveConfig,
  saveCredentials,
} from './lib/config.mjs'
import { invokeCapability } from './lib/invoke.mjs'
import { invokeHttpRouteStream } from './lib/stream.mjs'
import { publicConnectionView } from './lib/defaults.mjs'
import {
  checkInvokePolicy,
  cleanupExpiredTokens,
  deleteConnection,
  issueConfirmToken,
  listCapabilitiesForPrincipal,
  revokePrincipalGrants,
  setConnectionEnabled,
  expandGrantCapabilities,
  hasConnectionGrant,
  upsertConnection,
  upsertGrant,
} from './lib/policy.mjs'
import { requirePrincipalHeader } from './lib/principal.mjs'
import { checkInvokeRateLimit } from './lib/rate-limit.mjs'
import { installGatewayPlugins } from './lib/install-plugins.mjs'

await installGatewayPlugins()

const VERSION = '1.0.0'
const MAX_BODY_BYTES = 256 * 1024

let config = await loadConfig()
let credentials = await loadCredentials()
const hostSessionSecret = await loadOrCreateSessionSecret()

setInterval(cleanupExpiredTokens, 30_000)

function json(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('请求体过大'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

function secretEquals(presented, expected) {
  const left = Buffer.from(presented)
  const right = Buffer.from(expected)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

function auth(req) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  return secretEquals(token, hostSessionSecret)
}

function hostHeaderAllowed(hostHeader, listenPort) {
  if (typeof hostHeader !== 'string' || !Number.isInteger(listenPort) || listenPort <= 0) {
    return false
  }
  const value = hostHeader.trim().toLowerCase()
  const expected = String(listenPort)
  return value === `127.0.0.1:${expected}` || value === `localhost:${expected}`
}

function originHeaderAllowed(originHeader) {
  if (originHeader == null || originHeader === '') return true
  if (typeof originHeader !== 'string') return false
  let url
  try {
    url = new URL(originHeader)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.username || url.password) return false
  if (url.pathname !== '/' && url.pathname !== '') return false
  if (url.search || url.hash) return false
  const hostname = url.hostname.toLowerCase()
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1'
}

async function handleRequest(req, res) {
  if (!hostHeaderAllowed(req.headers.host, port) || !originHeaderAllowed(req.headers.origin)) {
    req.resume()
    return json(res, 403, { error: '禁止访问' })
  }

  if (!allowDevRequest(browserOrigin, req, res)) return
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)
  const path = url.pathname

  if (req.method === 'GET' && path === '/health') {
    return json(res, 200, {
      ok: true,
      version: VERSION,
      connections: config.connections.length,
    })
  }

  if (req.method === 'GET' && path === '/v1/session') {
    // Loopback-only server: bootstrap host pairing without prior secret.
    return json(res, 200, {
      hostSessionSecret,
      gatewayVersion: VERSION,
    })
  }

  if (!auth(req)) {
    return json(res, 401, { error: '未授权：需要 Bearer host session secret' })
  }

  if (req.method === 'GET' && path === '/v1/config') {
    return json(res, 200, {
      port: config.port,
      connections: config.connections.map((c) => publicConnectionView(c)),
      grants: config.grants,
    })
  }

  if (req.method === 'PUT' && path === '/v1/config') {
    const body = await readBody(req)
    if (body.connections) config.connections = body.connections
    if (body.grants) config.grants = body.grants
    if (body.port) config.port = Number(body.port) || config.port
    await saveConfig(config)
    return json(res, 200, { ok: true })
  }

  if (req.method === 'POST' && path === '/v1/connections/toggle') {
    const body = await readBody(req)
    setConnectionEnabled(config, body.connectionId, Boolean(body.enabled))
    await saveConfig(config)
    await appendAudit({
      action: 'connection.toggle',
      connectionId: body.connectionId,
      enabled: Boolean(body.enabled),
    })
    return json(res, 200, { ok: true })
  }

  if (req.method === 'POST' && path === '/v1/connections/upsert') {
    const body = await readBody(req)
    try {
      const saved = upsertConnection(config, body.connection || body)
      await saveConfig(config)
      await appendAudit({ action: 'connection.upsert', connectionId: saved.id })
      return json(res, 200, { ok: true, connection: publicConnectionView(saved) })
    } catch (err) {
      return json(res, 400, {
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  if (req.method === 'POST' && path === '/v1/connections/delete') {
    const body = await readBody(req)
    const connectionId = body.connectionId
    if (!connectionId) return json(res, 400, { error: '需要 connectionId' })
    if (connectionId === 'sepzok-llm') {
      return json(res, 400, { error: '不能删除内置 sepzok-llm 连接' })
    }
    const result = deleteConnection(config, connectionId)
    await saveConfig(config)
    await appendAudit({ action: 'connection.delete', connectionId, ...result })
    return json(res, 200, { ok: true, ...result })
  }

  if (req.method === 'POST' && path === '/v1/connections/probe') {
    return json(res, 501, { error: '连接探测暂未支持' })
  }

  if (req.method === 'POST' && path === '/v1/grants') {
    const body = await readBody(req)
    upsertGrant(config, {
      principal: body.principal,
      connectionId: body.connectionId,
      capabilities: body.capabilities || [],
      enabled: body.enabled !== false,
    })
    await saveConfig(config)
    await appendAudit({
      action: 'grant.upsert',
      principal: body.principal,
      connectionId: body.connectionId,
      capabilities: body.capabilities,
    })
    return json(res, 200, { ok: true })
  }

  if (req.method === 'DELETE' && path.startsWith('/v1/grants/')) {
    const principal = decodeURIComponent(path.slice('/v1/grants/'.length))
    const removed = revokePrincipalGrants(config, principal)
    await saveConfig(config)
    await appendAudit({ action: 'grant.revoke', principal, removed })
    return json(res, 200, { ok: true, removed })
  }

  if (req.method === 'PUT' && path === '/v1/credentials') {
    const body = await readBody(req)
    if (!body.ref || !body.credential) {
      return json(res, 400, { error: '需要 ref 与 credential' })
    }
    credentials[body.ref] = body.credential
    await saveCredentials(credentials)
    await appendAudit({ action: 'credential.upsert', ref: body.ref })
    return json(res, 200, { ok: true })
  }

  if (req.method === 'POST' && path === '/v1/http/refresh-index') {
    const body = await readBody(req)
    const connectionId = body.connectionId
    if (!connectionId) return json(res, 400, { error: '需要 connectionId' })
    const conn = config.connections.find((c) => c.id === connectionId)
    if (!conn) return json(res, 404, { error: `未知连接：${connectionId}` })
    if (conn.type === 'mcp') {
      return json(res, 400, { error: '仅 HTTP 连接可刷新索引' })
    }
    const { refreshHttpProviderIndex } = await import(
      './lib/refresh-provider-index.mjs'
    )
    const result = await refreshHttpProviderIndex(conn)
    const saved = upsertConnection(config, result.connection)
    await saveConfig(config)
    await appendAudit({
      action: 'http.indexRefresh',
      connectionId,
      code: result.code || '',
      ok: result.ok,
    })
    return json(res, 200, {
      ok: result.ok,
      code: result.code || '',
      connection: publicConnectionView(saved),
    })
  }

  if (req.method === 'POST' && path === '/v1/http/read-docs') {
    const principal = requirePrincipalHeader(req)
    if (!principal) {
      return json(res, 400, { error: '缺少或无效的 X-Sepzok-Principal 请求头' })
    }
    const body = await readBody(req)
    const connectionId = body.connectionId
    if (!connectionId) return json(res, 400, { error: '需要 connectionId' })
    const conn = config.connections.find((c) => c.id === connectionId)
    if (!conn) return json(res, 404, { error: `未知连接：${connectionId}` })
    if (!hasConnectionGrant(config, principal, connectionId)) {
      return json(res, 403, { error: `未授权：${principal} → ${connectionId}` })
    }
    if (conn.type === 'mcp') {
      return json(res, 400, { error: '仅 HTTP 连接可读取提供方说明书' })
    }
    const { readHttpProviderDocs } = await import('./lib/studio-http-provider.mjs')
    const result = await readHttpProviderDocs(conn)
    return json(res, 200, result)
  }

  if (req.method === 'POST' && path === '/v1/http/register-routes') {
    const principal = requirePrincipalHeader(req)
    if (!principal) {
      return json(res, 400, { error: '缺少或无效的 X-Sepzok-Principal 请求头' })
    }
    const body = await readBody(req)
    const connectionId = body.connectionId
    if (!connectionId) return json(res, 400, { error: '需要 connectionId' })
    const conn = config.connections.find((c) => c.id === connectionId)
    if (!conn) return json(res, 404, { error: `未知连接：${connectionId}` })
    if (!hasConnectionGrant(config, principal, connectionId)) {
      return json(res, 403, { error: `未授权：${principal} → ${connectionId}` })
    }
    if (conn.type === 'mcp') {
      return json(res, 400, { error: '仅 HTTP 连接可登记路由' })
    }
    const { registerHttpProviderRoutes } = await import(
      './lib/studio-http-provider.mjs'
    )
    const result = registerHttpProviderRoutes(conn, body.routes || [], { principal })
    if (!result.ok) {
      return json(res, 400, { error: result.error, code: result.code })
    }
    const saved = upsertConnection(config, result.connection)
    expandGrantCapabilities(config, principal, connectionId, result.names)
    await saveConfig(config)
    await appendAudit({
      action: 'http.registerRoutes',
      connectionId,
      principal,
      names: result.names,
    })
    return json(res, 200, {
      ok: true,
      names: result.names,
      connection: publicConnectionView(saved),
    })
  }

  if (req.method === 'POST' && path === '/v1/mcp/refresh') {
    const body = await readBody(req)
    const connectionId = body.connectionId
    if (!connectionId) return json(res, 400, { error: '需要 connectionId' })
    const conn = config.connections.find((c) => c.id === connectionId)
    if (!conn) return json(res, 404, { error: `未知连接：${connectionId}` })
    if (conn.type !== 'mcp') {
      return json(res, 400, { error: '仅手机端 MCP 连接可刷新工具' })
    }
    try {
      const { listMcpTools, toolToRoute } = await import('./lib/mcp-client.mjs')
      const tools = await listMcpTools(conn, credentials)
      const routes = tools.map(toolToRoute).filter(Boolean)
      const saved = upsertConnection(config, { ...conn, routes })
      await saveConfig(config)
      await appendAudit({
        action: 'mcp.refresh',
        connectionId,
        tools: routes.map((r) => r.name),
      })
      return json(res, 200, {
        ok: true,
        connection: publicConnectionView(saved),
        tools: routes,
      })
    } catch (err) {
      return json(res, 502, {
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  if (req.method === 'GET' && path === '/v1/capabilities') {
    const principal = requirePrincipalHeader(req)
    if (!principal) {
      return json(res, 400, { error: '缺少或无效的 X-Sepzok-Principal 请求头' })
    }
    return json(res, 200, {
      principal,
      capabilities: listCapabilitiesForPrincipal(config, principal),
    })
  }

  if (req.method === 'POST' && path === '/v1/confirm') {
    const body = await readBody(req)
    const principal = requirePrincipalHeader(req)
    if (!principal) {
      return json(res, 400, { error: '缺少或无效的 X-Sepzok-Principal 请求头' })
    }
    const argsHash = hashArgs(body.arguments)
    const policy = checkInvokePolicy(config, {
      principal,
      connectionId: body.connectionId,
      name: body.name,
      argsHash,
      confirmToken: null,
      args: body.arguments,
    })
    if (policy.ok) {
      return json(res, 200, { confirmRequired: false })
    }
    if (policy.code !== 428) {
      return json(res, policy.code, { error: policy.error })
    }
    const issued = issueConfirmToken({
      principal,
      connectionId: body.connectionId,
      name: body.name,
      argsHash,
    })
    return json(res, 200, {
      confirmRequired: true,
      ...issued,
      summary: `${principal} 请求 ${body.connectionId}.${body.name}`,
    })
  }

  if (req.method === 'POST' && path === '/v1/invoke') {
    const body = await readBody(req)
    const principal = requirePrincipalHeader(req)
    if (!principal) {
      return json(res, 400, { error: '缺少或无效的 X-Sepzok-Principal 请求头' })
    }
    const rate = checkInvokeRateLimit(principal)
    if (!rate.ok) {
      return json(res, rate.code, { error: rate.error })
    }
    const argsHash = hashArgs(body.arguments)
    const policy = checkInvokePolicy(config, {
      principal,
      connectionId: body.connectionId,
      name: body.name,
      argsHash,
      confirmToken: body.confirmToken || null,
      args: body.arguments,
    })
    if (!policy.ok) {
      await appendAudit({
        action: 'invoke.denied',
        principal,
        connectionId: body.connectionId,
        name: body.name,
        code: policy.code,
        error: policy.error,
      })
      return json(res, policy.code, {
        error: policy.error,
        confirmRequired: policy.confirmRequired || false,
      })
    }
    try {
      const result = await invokeCapability(
        policy.connection,
        policy.route,
        credentials,
        body.arguments,
      )
      await appendAudit({
        action: 'invoke.ok',
        principal,
        connectionId: body.connectionId,
        name: body.name,
        status: result.status,
        truncated: result.truncated,
      })
      return json(res, 200, { ok: true, result })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      await appendAudit({
        action: 'invoke.error',
        principal,
        connectionId: body.connectionId,
        name: body.name,
        error: message,
      })
      return json(res, 502, { error: message })
    }
  }

  if (req.method === 'POST' && path === '/v1/invoke-stream') {
    const body = await readBody(req)
    const principal = requirePrincipalHeader(req)
    if (!principal) {
      return json(res, 400, { error: '缺少或无效的 X-Sepzok-Principal 请求头' })
    }
    const rate = checkInvokeRateLimit(principal)
    if (!rate.ok) {
      return json(res, rate.code, { error: rate.error })
    }
    const argsHash = hashArgs(body.arguments)
    const policy = checkInvokePolicy(config, {
      principal,
      connectionId: body.connectionId,
      name: body.name,
      argsHash,
      confirmToken: body.confirmToken || null,
      args: body.arguments,
    })
    if (!policy.ok) {
      await appendAudit({
        action: 'invoke.denied',
        principal,
        connectionId: body.connectionId,
        name: body.name,
        code: policy.code,
        error: policy.error,
        stream: true,
      })
      return json(res, policy.code, {
        error: policy.error,
        confirmRequired: policy.confirmRequired || false,
      })
    }

    const ac = new AbortController()
    const onClose = () => {
      try {
        ac.abort()
      } catch {
        /* ignore */
      }
    }
    req.on('close', onClose)

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    })

    const writeEvent = (event, data) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    }

    try {
      const result = await invokeHttpRouteStream(
        policy.connection,
        policy.route,
        credentials,
        body.arguments,
        {
          signal: ac.signal,
          onDelta: (text) => writeEvent('delta', { text }),
        },
      )
      await appendAudit({
        action: 'invoke.stream.ok',
        principal,
        connectionId: body.connectionId,
        name: body.name,
        status: result.status,
        bytes: Buffer.byteLength(result.text || '', 'utf8'),
      })
      writeEvent('done', { ok: true, status: result.status, text: result.text })
      res.end()
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      const aborted = ac.signal.aborted || /abort/i.test(message)
      await appendAudit({
        action: aborted ? 'invoke.stream.cancel' : 'invoke.stream.error',
        principal,
        connectionId: body.connectionId,
        name: body.name,
        error: message,
      })
      if (!res.writableEnded) {
        writeEvent('error', { error: aborted ? '已取消' : message })
        res.end()
      }
    } finally {
      req.off('close', onClose)
    }
    return
  }

  if (req.method === 'GET' && path === '/v1/audit') {
    const limit = Number(url.searchParams.get('limit') || 200)
    const { readAuditTail } = await import('./lib/audit.mjs')
    return json(res, 200, { entries: await readAuditTail(limit) })
  }

  if (req.method === 'GET' && path === '/v1/audit/export') {
    const { exportAudit } = await import('./lib/audit.mjs')
    const text = await exportAudit()
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="pocket-gateway-audit.jsonl"',
    })
    res.end(text)
    return
  }

  return json(res, 404, { error: 'Not found' })
}

const port = Number(process.env.POCKET_GATEWAY_PORT) || config.port || 18402
const browserOrigin = devOrigin(process.env.SEPZOK_GATEWAY_DEV_ORIGIN, Number(process.env.POCKET_GATEWAY_PORT))
const host = '127.0.0.1'

const server = createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    console.error('[gateway]', err)
    json(res, 500, { error: err instanceof Error ? err.message : String(err) })
  })
})

server.listen(port, host, () => {
  console.log(`Sepzok gateway listening on http://${host}:${port}`)
  console.log(`Config: ~/.zaoget/gateway/config.json`)
})

export { server, hostSessionSecret }
