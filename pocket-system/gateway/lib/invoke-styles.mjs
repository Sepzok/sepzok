/**
 * Invoke-style registry. Keep ids aligned with
 * gateway/invoke-styles.contract.json and src/lib/capability/adapters/registry.ts.
 * Node / Kotlin / Swift each implement the same ids.
 */

import { requireAnthropicToAnthropic } from './chat-protocols.mjs'

export const INVOKE_STYLE_IDS = [
  'openai_chat',
  'anthropic_messages',
  'json_body',
  'mcp_tools_call',
  'json_map',
]

export function applyJsonMap(args, jsonMap) {
  const incoming = args && typeof args === 'object' && !Array.isArray(args) ? { ...args } : {}
  if (incoming.baseUrl) {
    throw new Error('禁止在 invoke 参数中覆盖 baseUrl')
  }
  let src
  if (incoming.body && typeof incoming.body === 'object' && !Array.isArray(incoming.body)) {
    src = { ...incoming.body }
  } else if (
    incoming.arguments &&
    typeof incoming.arguments === 'object' &&
    !Array.isArray(incoming.arguments)
  ) {
    src = { ...incoming.arguments }
  } else {
    src = { ...incoming }
    delete src.body
    delete src.arguments
    delete src.pathParams
    delete src.headers
    delete src.baseUrl
  }
  const fields = jsonMap?.fields
  if (!fields || typeof fields !== 'object') {
    return { ...incoming, body: src }
  }
  const out = {}
  for (const [from, to] of Object.entries(fields)) {
    if (from in src && typeof to === 'string' && to.trim()) {
      out[to] = src[from]
    }
  }
  for (const [k, v] of Object.entries(src)) {
    if (!(k in fields) && !(k in out)) out[k] = v
  }
  return { ...incoming, body: out }
}

const STYLES = {
  openai_chat(connection, route, args) {
    const incoming = args && typeof args === 'object' ? { ...args } : {}
    const body =
      incoming.body && typeof incoming.body === 'object' && !Array.isArray(incoming.body)
        ? { ...incoming.body }
        : {}
    if (!body.model && connection.defaultModel) {
      body.model = connection.defaultModel
    }
    if (!Array.isArray(body.messages)) {
      throw new Error('chat_completions 需要 body.messages 数组')
    }
    if (incoming.baseUrl) {
      throw new Error('禁止在 invoke 参数中覆盖 baseUrl；请切换已登记的 connectionId')
    }
    return { ...incoming, body }
  },

  anthropic_messages(connection, route, args) {
    const prepared = STYLES.openai_chat(connection, route, args)
    const converted = requireAnthropicToAnthropic(prepared.body)
    delete converted.stream
    return { ...prepared, body: converted }
  },

  json_body(connection, route, args) {
    const incoming = args && typeof args === 'object' ? { ...args } : {}
    if (incoming.baseUrl) {
      throw new Error('禁止在 invoke 参数中覆盖 baseUrl')
    }
    let b =
      incoming.body && typeof incoming.body === 'object' && !Array.isArray(incoming.body)
        ? { ...incoming.body }
        : null
    if (!b) {
      const { pathParams: _pp, headers: _h, body: _b, baseUrl: _bu, ...rest } = incoming
      b = { ...rest }
    }
    return { ...incoming, body: b }
  },

  json_map(connection, route, args) {
    return applyJsonMap(args, route?.jsonMap)
  },
}

export function prepareArgs(connection, route, args) {
  const style = route?.invokeStyle || ''
  const handler = STYLES[style]
  if (handler) return handler(connection, route, args)
  const incoming = args && typeof args === 'object' ? { ...args } : {}
  if (incoming.baseUrl) {
    throw new Error('禁止在 invoke 参数中覆盖 baseUrl')
  }
  return incoming
}

export function listRegisteredInvokeStyles() {
  return Object.keys(STYLES)
}
