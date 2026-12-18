import { consumeJsonSseBuffer, consumeOpenAiSseBuffer } from './sse.mjs'
import { httpRequestContentType, prepareArgs } from './invoke.mjs'
import { assertInvokeTarget, fetchInvoke } from './http-target.mjs'

function isSpeechStreamRoute(connection, route) {
  return (
    (connection?.id === 'sepzok-speech' ||
      connection?.provider === 'zaoget_speech') &&
    (route?.name === 'speech_recognize' || route?.name === 'speech_synthesis') &&
    route?.invokeStyle === 'json_body'
  )
}

/**
 * Whether this connection/route may be streamed.
 * sepzok-llm chat_completions, or sepzok-speech JSON SSE.
 */
export function assertStreamable(connection, route) {
  if (connection?.provider === 'ondevice_llm') {
    throw new Error('设备内模型仅安装版 Android 可用')
  }
  const llmOk =
    (connection?.provider === 'openai_compat' || connection?.id === 'sepzok-llm') &&
    route?.name === 'chat_completions' &&
    route?.invokeStyle === 'openai_chat'
  const speechOk = isSpeechStreamRoute(connection, route)
  if (!llmOk && !speechOk) {
    throw new Error(
      '流式仅支持 sepzok-llm chat_completions 或 sepzok-speech 语音路由；其它 route 请用普通 invoke',
    )
  }
  if (connection?.type !== 'http') {
    throw new Error('流式仅支持 HTTP 连接')
  }
}

function authHeaders(connection, credentials, baseHeaders) {
  const headers = { ...baseHeaders }
  const credentialHeaderNames = []
  const credRef = connection.credentialRef
  if (credRef && credentials[credRef]) {
    const cred = credentials[credRef]
    if (cred.type === 'headers') {
      let map = cred.headers
      if (!map && typeof cred.value === 'string' && cred.value.trim()) {
        try {
          map = JSON.parse(cred.value)
        } catch {
          map = null
        }
      }
      if (map && typeof map === 'object') {
        for (const [k, v] of Object.entries(map)) {
          if (k && v != null) {
            headers[k] = String(v)
            credentialHeaderNames.push(k)
          }
        }
      }
    } else if (cred.type === 'bearer' && cred.token) {
      headers.Authorization = `Bearer ${cred.token}`
      credentialHeaderNames.push('authorization')
    } else if (cred.type === 'header' && cred.name && cred.value) {
      headers[cred.name] = cred.value
      credentialHeaderNames.push(cred.name)
    }
  }
  return { headers, credentialHeaderNames }
}

/**
 * Stream OpenAI chat completions; call onDelta for each text piece.
 * @returns {Promise<{ ok: boolean, status: number, text: string }>}
 */
export async function invokeHttpRouteStream(
  connection,
  route,
  credentials,
  args,
  { onDelta, signal } = {},
) {
  assertStreamable(connection, route)

  const incoming = args && typeof args === 'object' ? { ...args } : {}
  const bodyIn =
    incoming.body && typeof incoming.body === 'object' && !Array.isArray(incoming.body)
      ? { ...incoming.body }
      : {}
  bodyIn.stream = true
  const prepared = prepareArgs(connection, route, { ...incoming, body: bodyIn })

  const baseUrl = String(connection.baseUrl || '').replace(/\/$/, '')
  if (!baseUrl) throw new Error('连接未配置 baseUrl')

  let path = route.path || '/'
  let url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`

  const { headers, credentialHeaderNames } = authHeaders(connection, credentials, {
    Accept: 'text/event-stream',
    'Content-Type': httpRequestContentType(connection),
  })
  assertInvokeTarget(url)

  const res = await fetchInvoke(
    url,
    {
      method: route.method || 'POST',
      headers,
      body: JSON.stringify(prepared.body),
      signal,
    },
    credentialHeaderNames,
  )

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(
      `上游 HTTP ${res.status}${errText ? `：${errText.slice(0, 400)}` : ''}`,
    )
  }
  if (!res.body) {
    throw new Error('上游未返回可读流；该端点可能不支持 stream=true')
  }

  const jsonSse = isSpeechStreamRoute(connection, route)
  const consume = jsonSse ? consumeJsonSseBuffer : consumeOpenAiSseBuffer
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''
  let sawDone = false

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    const consumed = consume(buffer, decoder.decode(value, { stream: true }))
    buffer = consumed.buffer
    for (const delta of consumed.deltas) {
      full += delta
      if (typeof onDelta === 'function') onDelta(delta)
    }
    if (consumed.done) sawDone = true
  }

  // Flush trailing buffer
  if (buffer.trim()) {
    const consumed = consume(buffer + '\n', '')
    for (const delta of consumed.deltas) {
      full += delta
      if (typeof onDelta === 'function') onDelta(delta)
    }
    if (consumed.done) sawDone = true
  }

  void sawDone
  return { ok: true, status: res.status, text: full }
}
