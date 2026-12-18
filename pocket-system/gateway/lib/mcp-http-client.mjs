/**
 * Mobile MCP client — Streamable HTTP only (JSON responses).
 * See gateway/MOBILE_MCP.md. No stdio / local process transport.
 */

import { assertInvokeTarget, fetchInvoke } from './http-target.mjs'

const PROTOCOL_VERSION = '2024-11-05'
const DEFAULT_TIMEOUT_MS = 30_000
const MAX_RESPONSE_BYTES = 64 * 1024

function applyCredentialHeaders(headers, connection, credentials) {
  const out = { ...headers }
  const credentialHeaderNames = []
  const credRef = connection.credentialRef
  if (!credRef || !credentials?.[credRef]) {
    return { headers: out, credentialHeaderNames }
  }
  const cred = credentials[credRef]
  if (cred.type === 'headers' && cred.headers && typeof cred.headers === 'object') {
    for (const [k, v] of Object.entries(cred.headers)) {
      if (k && v != null) {
        out[k] = String(v)
        credentialHeaderNames.push(k)
      }
    }
    return { headers: out, credentialHeaderNames }
  }
  if (cred.type === 'headers' && typeof cred.value === 'string' && cred.value.trim()) {
    try {
      const parsed = JSON.parse(cred.value)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          if (k && v != null) {
            out[k] = String(v)
            credentialHeaderNames.push(k)
          }
        }
      }
    } catch {
      throw new Error('MCP 凭证 headers 不是合法 JSON 对象')
    }
    return { headers: out, credentialHeaderNames }
  }
  if (cred.type === 'bearer' && cred.token) {
    out.Authorization = `Bearer ${cred.token}`
    credentialHeaderNames.push('authorization')
  } else if (cred.type === 'header' && cred.name) {
    out[cred.name] = cred.value ?? ''
    credentialHeaderNames.push(cred.name)
  }
  return { headers: out, credentialHeaderNames }
}

function mcpEndpoint(connection) {
  const url = String(connection.baseUrl || '').trim()
  if (!url) throw new Error(`MCP 连接 ${connection.id} 缺少 url/baseUrl`)
  return assertInvokeTarget(url).href.replace(/\/$/, '')
}

async function readBodyLimited(res, maxBytes = MAX_RESPONSE_BYTES) {
  const buf = Buffer.from(await res.arrayBuffer())
  const truncated = buf.byteLength > maxBytes
  const slice = truncated ? buf.subarray(0, maxBytes) : buf
  const text = new TextDecoder().decode(slice)
  return { text, truncated, bytes: buf.byteLength }
}

/**
 * POST one JSON-RPC request; prefer application/json body.
 * text/event-stream is accepted but P0 parses JSON only (SSE unsupported → error).
 */
export async function mcpRpc(connection, credentials, method, params, options = {}) {
  const endpoint = mcpEndpoint(connection)
  const id = options.id ?? Date.now() % 1_000_000_000
  const body = {
    jsonrpc: '2.0',
    id,
    method,
    params: params ?? {},
  }
  const authed = applyCredentialHeaders(
    {
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      'MCP-Protocol-Version': PROTOCOL_VERSION,
    },
    connection,
    credentials,
  )

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  let res
  try {
    res = await fetchInvoke(
      endpoint,
      {
        method: 'POST',
        headers: authed.headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      },
      authed.credentialHeaderNames,
    )
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error(`MCP 调用超时：${method}`)
    throw err
  } finally {
    clearTimeout(timer)
  }

  if (res.status === 401) {
    throw new Error('MCP 鉴权失败（HTTP 401）')
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase()
  if (contentType.includes('text/event-stream')) {
    throw new Error('手机端 MCP 不支持 SSE 运输；请使用 Streamable HTTP 并返回 application/json')
  }

  const { text, truncated, bytes } = await readBodyLimited(res)
  if (!res.ok) {
    throw new Error(
      `MCP HTTP ${res.status}${text ? `：${text.slice(0, 400)}` : ''}`,
    )
  }

  let msg
  try {
    msg = JSON.parse(text)
  } catch {
    throw new Error('MCP 响应不是合法 JSON')
  }

  if (msg.error) {
    const errMsg = msg.error.message || JSON.stringify(msg.error)
    const code = msg.error.code != null ? ` [${msg.error.code}]` : ''
    throw new Error(`MCP JSON-RPC 错误${code}：${errMsg}`)
  }

  return {
    result: msg.result,
    truncated,
    bytes,
    status: res.status,
  }
}

export async function initializeMcp(connection, credentials) {
  await mcpRpc(connection, credentials, 'initialize', {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: 'pocket-mobile-gateway', version: '1.0.0' },
  })
  // notifications/initialized — optional; ignore failures
  try {
    const endpoint = mcpEndpoint(connection)
    const authed = applyCredentialHeaders(
      {
        Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
        'MCP-Protocol-Version': PROTOCOL_VERSION,
      },
      connection,
      credentials,
    )
    await fetchInvoke(
      endpoint,
      {
        method: 'POST',
        headers: authed.headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'notifications/initialized',
          params: {},
        }),
      },
      authed.credentialHeaderNames,
    )
  } catch {
    /* optional */
  }
}

export function toolToRoute(tool) {
  const name = String(tool?.name || '').trim()
  if (!name) return null
  const readOnly = isReadOnlyToolName(name)
  return {
    name,
    method: 'POST',
    path: '/',
    readOnly,
    confirmRequired: !readOnly,
    invokeStyle: 'mcp_tools_call',
    description: typeof tool.description === 'string' ? tool.description.slice(0, 500) : '',
    inputSchema:
      tool.inputSchema && typeof tool.inputSchema === 'object' ? tool.inputSchema : undefined,
  }
}

export function isReadOnlyToolName(name) {
  return /^(list_|get_|search_|read_|find_|query_)/i.test(name) || /_(list|get|search|read)$/i.test(name)
}

export async function listMcpToolsHttp(connection, credentials) {
  await initializeMcp(connection, credentials)
  const { result } = await mcpRpc(connection, credentials, 'tools/list', {})
  const tools = Array.isArray(result?.tools) ? result.tools : []
  return tools
}

function extractToolArguments(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return {}
  if (args.arguments && typeof args.arguments === 'object' && !Array.isArray(args.arguments)) {
    return args.arguments
  }
  if (args.body && typeof args.body === 'object' && !Array.isArray(args.body)) {
    return args.body
  }
  const { baseUrl: _b, query: _q, arguments: _a, body: _body, ...rest } = args
  return rest
}

export async function invokeMcpToolHttp(connection, route, credentials, args) {
  await initializeMcp(connection, credentials)
  const callArgs = extractToolArguments(args)

  const { result, truncated, bytes, status } = await mcpRpc(
    connection,
    credentials,
    'tools/call',
    {
      name: route.name,
      arguments: callArgs || {},
    },
  )
  return {
    ok: true,
    status: status || 200,
    data: result,
    truncated,
    bytes,
  }
}
