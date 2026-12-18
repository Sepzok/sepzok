export interface GatewayRouteInfo {
  name: string
  method?: string
  path?: string
  readOnly?: boolean
  confirmRequired?: boolean
  invokeStyle?: string
  /** Declarative field rename for invokeStyle=json_map. */
  jsonMap?: { fields?: Record<string, string> }
  description?: string
  inputSchema?: unknown
}

export type GatewayProvider = 'http' | 'openai_compat' | string

export type SpeechRouteMode = 'cloud' | 'ondevice' | 'ondevice_missing'

export interface GatewayConnectionInfo {
  id: string
  type: 'http' | 'mcp'
  provider?: GatewayProvider
  enabled: boolean
  label: string
  baseUrl?: string
  defaultModel?: string
  credentialRef?: string
  /** Hybrid sepzok-speech: ASR route backend */
  speechAsrRoute?: SpeechRouteMode
  /** Hybrid sepzok-speech: TTS route backend */
  speechTtsRoute?: SpeechRouteMode
  /** Selected on-device ASR pack; empty when ASR is cloud */
  speechAsrPackId?: string
  /** Selected on-device TTS pack; empty when TTS is cloud */
  speechTtsPackId?: string
  /**
   * Optional machine table URL. Same origin as baseUrl unless the HTTP
   * template pinned it at install (`agentIndexPinned`).
   */
  agentIndexUrl?: string
  agentIndexPinned?: boolean
  /** Routes from the HTTP template before an index refresh. */
  templateRoutes?: GatewayRouteInfo[]
  /** Last index refresh code: empty, index_absent, index_invalid, index_cross_origin, index_fetch_failed. */
  indexCode?: string
  /** Declared provider docs paths from the last successful table. */
  agentDocs?: { path: string; title?: string }[]
  routes: GatewayRouteInfo[]
}

export interface GatewayGrant {
  principal: string
  connectionId: string
  capabilities: string[]
  enabled?: boolean
}

export interface GatewayCapability {
  connectionId: string
  connectionLabel: string
  name: string
  type: string
  provider?: string
  method?: string
  path?: string
  readOnly: boolean
  confirmRequired: boolean
  description?: string
  inputSchema?: unknown
  /** light-app route whose callee answers: invoke returns its payload. */
  returnsResult?: boolean
}

export interface GatewaySettings {
  baseUrl: string
  hostSessionSecret: string
}

export type CapabilityRequest = import('../../types.ts').CapabilityRequest

export interface InvokeResult {
  ok: boolean
  result?: {
    ok: boolean
    status: number
    data: unknown
    truncated?: boolean
    bytes?: number
  }
  error?: string
  confirmRequired?: boolean
}

export interface ConfirmPayload {
  confirmRequired: boolean
  confirmToken?: string
  expiresInSec?: number
  summary?: string
  error?: string
}

