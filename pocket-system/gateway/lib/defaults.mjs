/** Builtin connection templates shared by Node gateway defaults / migrate. */

import {
  openAiChatPath,
  presetBaseUrl,
  presetDefaultModel,
} from './chat-protocols.mjs'
import {
  OFFICIAL_CONNECTION_RENAME,
  rewriteOfficialConnectionId,
  rewriteOfficialCredentialRef,
  rewriteOfficialProvider,
} from './official-ids.mjs'

export function sepzokLlmConnection() {
  return {
    id: 'sepzok-llm',
    type: 'http',
    provider: 'openai_compat',
    enabled: false,
    label: '宿主 LLM（OpenAI 兼容）',
    baseUrl: presetBaseUrl(),
    defaultModel: presetDefaultModel(),
    credentialRef: 'sepzok-llm',
    routes: [
      {
        name: 'chat_completions',
        method: 'POST',
        path: openAiChatPath(),
        readOnly: true,
        confirmRequired: false,
        invokeStyle: 'openai_chat',
      },
    ],
  }
}

/** Shape captured at import. Call sepzokLlmConnection after plugins install. */
export const SEPZOK_LLM_CONNECTION = sepzokLlmConnection()

export const DEMO_HTTP_CONNECTION = {
  id: 'demo-http',
  type: 'http',
  provider: 'http',
  enabled: false,
  label: '示例 HTTP API',
  baseUrl: 'https://httpbin.org',
  credentialRef: '',
  routes: [
    {
      name: 'get_ip',
      method: 'GET',
      path: '/ip',
      readOnly: true,
      confirmRequired: false,
    },
  ],
}

/** Synced from host to Sepzok cloud /v1/speech (session bearer; OpenSpeech key server-side). */
export const SEPZOK_SPEECH_CONNECTION = {
  id: 'sepzok-speech',
  type: 'http',
  provider: 'sepzok_speech',
  enabled: false,
  label: '豆包语音（随造云 / OpenSpeech）',
  baseUrl: '',
  credentialRef: 'sepzok-speech',
  routes: [
    {
      name: 'speech_synthesis',
      method: 'POST',
      path: '/speech/tts',
      readOnly: true,
      confirmRequired: false,
      invokeStyle: 'json_body',
    },
    {
      name: 'speech_recognize',
      method: 'POST',
      path: '/speech/asr',
      readOnly: true,
      confirmRequired: false,
      invokeStyle: 'json_body',
    },
  ],
}

/** Synced from host to Sepzok cloud /v1/web-search (session bearer; WSA key server-side). */
export const SEPZOK_WEB_CONNECTION = {
  id: 'sepzok-web',
  type: 'http',
  provider: 'sepzok_web_search',
  enabled: false,
  label: '联网搜索（随造云 / 腾讯 WSA）',
  baseUrl: '',
  credentialRef: 'sepzok-web',
  routes: [
    {
      name: 'web_search',
      method: 'POST',
      path: '/web-search',
      readOnly: true,
      confirmRequired: false,
      invokeStyle: 'json_body',
    },
    {
      name: 'news_headlines',
      method: 'POST',
      path: '/web-search/news',
      readOnly: true,
      confirmRequired: false,
      invokeStyle: 'json_body',
    },
  ],
}

export function defaultGatewayConfig() {
  return {
    port: 18402,
    connections: [
      sepzokLlmConnection(),
      structuredClone(SEPZOK_WEB_CONNECTION),
      structuredClone(SEPZOK_SPEECH_CONNECTION),
      structuredClone(DEMO_HTTP_CONNECTION),
    ],
    grants: [],
  }
}

/**
 * One-way rewrite of stored pocket-* official ids / refs / providers.
 * Returns true when the in-memory config changed (caller must write back).
 */
export function renameOfficialConnectionIds(config) {
  if (!config || typeof config !== 'object') return false
  let changed = false
  if (!Array.isArray(config.connections)) config.connections = []
  if (!Array.isArray(config.grants)) config.grants = []

  const seen = new Set()
  const nextConnections = []
  for (const raw of config.connections) {
    const c = raw && typeof raw === 'object' ? raw : {}
    const nextId = rewriteOfficialConnectionId(c.id)
    const nextRef = rewriteOfficialCredentialRef(c.credentialRef)
    const nextProvider = rewriteOfficialProvider(c.provider)
    if (nextId !== c.id || nextRef !== c.credentialRef || nextProvider !== c.provider) {
      changed = true
      c.id = nextId
      c.credentialRef = nextRef
      c.provider = nextProvider
    }
    if (c.id && seen.has(c.id)) continue
    if (c.id) seen.add(c.id)
    nextConnections.push(c)
  }
  if (nextConnections.length !== config.connections.length) changed = true
  config.connections = nextConnections

  for (const g of config.grants) {
    if (!g || typeof g !== 'object') continue
    const nextId = rewriteOfficialConnectionId(g.connectionId)
    if (nextId !== g.connectionId) {
      changed = true
      g.connectionId = nextId
    }
  }
  return changed
}

/** One-way move of credentials[pocket-*|sepzap-*] → credentials[sepzap-*]. */
export function renameOfficialCredentials(creds) {
  const next = creds && typeof creds === 'object' ? { ...creds } : {}
  let changed = false
  for (const [from, to] of Object.entries(OFFICIAL_CONNECTION_RENAME)) {
    if (!Object.prototype.hasOwnProperty.call(next, from)) continue
    if (!Object.prototype.hasOwnProperty.call(next, to)) {
      next[to] = next[from]
    }
    delete next[from]
    changed = true
  }
  return { creds: next, changed }
}

export function ensureBuiltinConnections(config) {
  if (!Array.isArray(config.connections)) config.connections = []
  renameOfficialConnectionIds(config)
  const ids = new Set(config.connections.map((c) => c.id))
  if (!ids.has('sepzok-llm')) {
    config.connections.unshift(sepzokLlmConnection())
  }
  if (!ids.has('sepzok-web')) {
    const llmIdx = config.connections.findIndex((c) => c.id === 'sepzok-llm')
    config.connections.splice(
      llmIdx >= 0 ? llmIdx + 1 : 0,
      0,
      structuredClone(SEPZOK_WEB_CONNECTION),
    )
  }
  if (!ids.has('sepzok-speech')) {
    const webIdx = config.connections.findIndex((c) => c.id === 'sepzok-web')
    const llmIdx = config.connections.findIndex((c) => c.id === 'sepzok-llm')
    const at = webIdx >= 0 ? webIdx + 1 : llmIdx >= 0 ? llmIdx + 1 : 0
    config.connections.splice(at, 0, structuredClone(SEPZOK_SPEECH_CONNECTION))
  }
  if (!ids.has('demo-http')) {
    config.connections.push(structuredClone(DEMO_HTTP_CONNECTION))
  }
  return config
}

export function publicConnectionView(c) {
  return {
    id: c.id,
    type: c.type,
    provider:
      c.provider ||
      (c.id === 'sepzok-llm'
        ? 'openai_compat'
        : c.id === 'sepzok-web'
          ? 'sepzok_web_search'
          : c.id === 'sepzok-speech'
            ? 'sepzok_speech'
            : 'http'),
    enabled: c.enabled !== false,
    label: c.label || c.id,
    baseUrl: c.baseUrl,
    defaultModel: c.defaultModel || '',
    credentialRef: c.credentialRef || '',
    agentIndexUrl: c.agentIndexUrl || '',
    agentIndexPinned: Boolean(c.agentIndexPinned),
    indexCode: c.indexCode || '',
    agentDocs: Array.isArray(c.agentDocs) ? c.agentDocs : [],
    routes: (c.routes || []).map((r) => ({
      name: r.name,
      method: r.method,
      path: r.path,
      readOnly: Boolean(r.readOnly),
      confirmRequired: Boolean(r.confirmRequired),
      invokeStyle: r.invokeStyle || '',
      description: r.description || '',
      inputSchema: r.inputSchema,
      jsonMap: r.jsonMap,
    })),
  }
}
