/** Capability kernel types — host-side, not a Cordis runtime. */

export type FiberState =
  | 'pending'
  | 'probing'
  | 'active'
  | 'degraded'
  | 'failed'
  | 'disposed'

/** Transport fiber for the device gateway itself. */
export const GATEWAY_FIBER_ID = 'gateway'

export interface ConnectionFiber {
  id: string
  state: FiberState
  /** Stable machine code, e.g. not_paired / health_failed / sync_skipped. */
  code?: string
  reason?: string
  retryable?: boolean
  updatedAt: number
}

export interface GatewayFailure {
  code: string
  message: string
  retryable: boolean
  confirmRequired?: boolean
  status?: number
  fiberState?: FiberState
  connectionId?: string
}

export type CapabilityPackageKind = 'official' | 'template'

export type HostSyncId = 'sepzok-llm' | 'sepzok-reply' | 'sepzok-speech' | 'sepzok-web'

export interface CapabilityPackageRoute {
  name: string
  method?: string
  path?: string
  readOnly?: boolean
  confirmRequired?: boolean
  invokeStyle?: string
  jsonMap?: { fields?: Record<string, string> }
  description?: string
}

export interface CapabilityPackage {
  id: string
  kind: CapabilityPackageKind
  title: string
  summary: string
  connectionType: 'http' | 'mcp'
  provider: string
  /** Suggested connection id; install may suffix if taken. */
  suggestedConnectionId: string
  needsCredential: boolean
  credentialHint?: string
  hostSyncId?: HostSyncId
  /** No secrets. */
  draft: {
    type: 'http' | 'mcp'
    provider: string
    label: string
    baseUrl?: string
    routes: CapabilityPackageRoute[]
  }
  /** Example MCP install JSON (templates only). */
  mcpInstallExample?: string
}

export const INVOKE_STYLE_IDS = [
  'openai_chat',
  'anthropic_messages',
  'json_body',
  'mcp_tools_call',
  'json_map',
] as const

export type InvokeStyleId = (typeof INVOKE_STYLE_IDS)[number]
