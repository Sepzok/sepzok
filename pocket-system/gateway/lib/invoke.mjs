import { prepareArgs } from './invoke-styles.mjs'
import { requireAnthropicToOpenAi } from './chat-protocols.mjs'
import { assertInvokeTarget, fetchInvoke } from './http-target.mjs'

const MAX_RESPONSE_BYTES_DEFAULT = 64 * 1024
const MAX_RESPONSE_BYTES_LLM = 512 * 1024

const MAX_RESPONSE_BYTES_SPEECH = 2 * 1024 * 1024

function maxBytesForConnection(connection) {
  if (
    connection?.provider === 'openai_compat' ||
    connection?.provider === 'anthropic' ||
    connection?.id === 'sepzok-llm'
  ) {
    return MAX_RESPONSE_BYTES_LLM
  }
  if (connection?.id === 'sepzok-speech' || connection?.provider === 'zaoget_speech') {
    return MAX_RESPONSE_BYTES_SPEECH
  }
  return MAX_RESPONSE_BYTES_DEFAULT
}

export { prepareArgs }

/** CloudBase text-type JSON caps at ~100KB; speech ASR WAV must use octet-stream. */
export function httpRequestContentType(connection) {
  if (
    connection?.id === 'sepzok-speech' ||
    connection?.provider === 'zaoget_speech'
  ) {
    return 'application/octet-stream'
  }
  return 'application/json'
}

export async function invokeHttpRoute(connection, route, credentials, args) {
  if (connection?.provider === 'ondevice_llm') {
    throw new Error('设备内模型仅安装版 Android 可用')
  }
  const prepared = prepareArgs(connection, route, args)
  const baseUrl = String(connection.baseUrl || '').replace(/\/$/, '')
  if (!baseUrl) throw new Error('连接未配置 baseUrl')

  let path = route.path || '/'
  if (
    prepared &&
    typeof prepared === 'object' &&
    prepared.pathParams &&
    typeof prepared.pathParams === 'object'
  ) {
    for (const [key, val] of Object.entries(prepared.pathParams)) {
      path = path.replace(`{${key}}`, encodeURIComponent(String(val)))
    }
  }
  let url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`

  const headers = { Accept: 'application/json' }
  let body

  if (prepared?.query && typeof prepared.query === 'object') {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(prepared.query)) {
      if (v != null) qs.set(k, String(v))
    }
    const q = qs.toString()
    if (q) url += `${url.includes('?') ? '&' : '?'}${q}`
  }

  if (prepared?.body != null && route.method !== 'GET' && route.method !== 'HEAD') {
    headers['Content-Type'] = httpRequestContentType(connection)
    body = JSON.stringify(prepared.body)
  }

  const result = await fetchWithAuth(
    url,
    { method: route.method || 'GET', headers, body },
    connection,
    credentials,
    maxBytesForConnection(connection),
  )
  return normalizeHttpData(route, result)
}

function applyCredentialHeaders(headers, connection, credentials) {
  const names = []
  const credRef = connection.credentialRef
  if (credRef && credentials[credRef]) {
    const cred = credentials[credRef]
    if (cred.type === 'headers') {
      let map = cred.headers
      if (!map && typeof cred.value === 'string' && cred.value.trim()) {
        map = JSON.parse(cred.value)
      }
      if (map && typeof map === 'object') {
        for (const [k, v] of Object.entries(map)) {
          if (k && v != null) {
            headers[k] = String(v)
            names.push(k)
          }
        }
      }
    } else if (cred.type === 'bearer' && cred.token) {
      headers.Authorization = `Bearer ${cred.token}`
      names.push('authorization')
    } else if (cred.type === 'header' && cred.name && cred.value) {
      headers[cred.name] = cred.value
      names.push(cred.name)
    }
  }
  return names
}

async function fetchWithAuth(url, init, connection, credentials, maxBytes) {
  assertInvokeTarget(url)
  const headers = { ...init.headers }
  const credentialHeaderNames = applyCredentialHeaders(headers, connection, credentials)
  const res = await fetchInvoke(
    url,
    { method: init.method, headers, body: init.body },
    credentialHeaderNames,
  )
  const buf = await res.arrayBuffer()
  const truncated = buf.byteLength > maxBytes
  const slice = truncated ? buf.slice(0, maxBytes) : buf
  const text = new TextDecoder().decode(slice)
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = text
  }

  return {
    ok: res.ok,
    status: res.status,
    data,
    truncated,
    bytes: buf.byteLength,
  }
}

function normalizeHttpData(route, result) {
  if (
    route?.invokeStyle === 'anthropic_messages' &&
    result.ok &&
    result.data &&
    typeof result.data === 'object' &&
    !Array.isArray(result.data)
  ) {
    return { ...result, data: requireAnthropicToOpenAi(result.data) }
  }
  return result
}

export async function invokeCapability(connection, route, credentials, args) {
  if (connection.type === 'http') {
    return invokeHttpRoute(connection, route, credentials, args)
  }
  if (connection.type === 'mcp') {
    const { invokeMcpTool } = await import('./mcp-client.mjs')
    return invokeMcpTool(connection, route, credentials, args)
  }
  throw new Error(`不支持的连接类型：${connection.type}`)
}
