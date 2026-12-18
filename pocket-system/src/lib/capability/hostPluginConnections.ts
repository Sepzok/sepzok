import { listProtocolWires } from '../llm/protocolWireRegistry.ts'

const OFFICIAL_HTTP_PROVIDERS = new Set<string>([
  ...listProtocolWires().map((wire) => wire.gatewayProvider),
  'zaoget_web_search',
  'zaoget_speech',
])

export type HostPluginConnectionHint = {
  id?: string
  type?: string
  provider?: string
  enabled?: boolean
}

/** User HTTP routes — not official sepzok-llm / web / speech. */
export function isHttpCapabilityConnection(
  connection: HostPluginConnectionHint,
): boolean {
  if (connection.enabled === false) return false
  if (connection.type === 'mcp' || connection.provider === 'mcp') return false
  if (connection.provider && OFFICIAL_HTTP_PROVIDERS.has(connection.provider)) {
    return false
  }
  return connection.type === 'http' || connection.provider === 'http'
}

export function isMcpCapabilityConnection(
  connection: HostPluginConnectionHint,
): boolean {
  if (connection.enabled === false) return false
  return connection.type === 'mcp' || connection.provider === 'mcp'
}
