import { EXTRA_BRIDGE_ROLES } from './capability/pluginBridgeRoles.extra.ts'
import {
  bridgeRoleRecord as openBridgeRoleRecord,
  type BridgeRoleRecord,
} from './capability/pluginBridgeRoles.generated.ts'
import { activeChannelId } from './capability/query.ts'

function bridgeRoleRecord(role: string): BridgeRoleRecord | null {
  const open = openBridgeRoleRecord(role)
  const extra = (EXTRA_BRIDGE_ROLES as Record<string, BridgeRoleRecord>)[role]
  if (open && extra) {
    if (extra.pluginId !== open.pluginId) {
      throw new Error(`bridge role ${role} plugin mismatch`)
    }
    const channels = [...new Set([...open.channels, ...extra.channels])].sort((a, b) =>
      a.localeCompare(b),
    )
    return { ...open, channels }
  }
  return extra ?? open
}

export function hostToken(page: Window | undefined = typeof window === 'undefined' ? undefined : window): string {
  return page?.__sepzokHostBridgeToken?.trim() || ''
}

const ROLE_ABSENT = JSON.stringify({
  ok: false,
  status: 404,
  body: { error: 'bridge role absent', code: 'bridge_role_absent' },
})

function nodeNeedsNative(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false
  if (Array.isArray(node)) return node.some(nodeNeedsNative)
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key.startsWith('@')) return true
    if (nodeNeedsNative(value)) return true
  }
  return false
}

function renderAbsentNode(node: unknown, method: string): unknown {
  if (typeof node === 'string') return node.replaceAll('{{method}}', method)
  if (Array.isArray(node)) return node.map((item) => renderAbsentNode(item, method))
  if (!node || typeof node !== 'object') return node
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key.startsWith('@')) continue
    out[key] = renderAbsentNode(value, method)
  }
  return out
}

function chosenAbsent(role: string, method: string): Record<string, unknown> | null {
  const spec = bridgeRoleRecord(role)?.absent
  if (!spec) return null
  if (spec.routes) return { '@native': true }
  const methods = spec.methods
  const chosen =
    methods && Object.prototype.hasOwnProperty.call(methods, method) ? methods[method] : spec.default
  if (!chosen || typeof chosen !== 'object' || Array.isArray(chosen)) return null
  return chosen
}

/** Closed envelope for a role this channel did not select. Host fields stay on the native stub. */
export function absentBridgeEnvelope(role: string, method: string): string {
  const chosen = chosenAbsent(role, method)
  if (!chosen || nodeNeedsNative(chosen)) return ROLE_ABSENT
  return JSON.stringify(renderAbsentNode(chosen, method))
}

function invokeAndroidPlugin(
  pluginId: string,
  method: string,
  bodyJson: string,
): string | null | undefined {
  const android = typeof window !== 'undefined' ? window.SepzokAndroid : undefined
  if (!android || typeof android.pluginCall !== 'function') return undefined
  // Member call. Extracting pluginCall breaks the Android WebView bridge.
  return android.pluginCall(hostToken(), pluginId, method, bodyJson)
}

/**
 * Android plugin call for one bridge role.
 * The channel map names the plugin. A role this channel did not select returns
 * that plugin's absent envelope. Host-backed absent fields still call the same
 * plugin id, which is the native absent stub.
 */
export function callPluginByRole(role: string, method: string, bodyJson: string): string {
  const row = bridgeRoleRecord(role)
  if (!row) return ROLE_ABSENT
  const live = row.channels.includes(activeChannelId())
  if (live || nodeNeedsNative(chosenAbsent(role, method))) {
    const raw = invokeAndroidPlugin(row.pluginId, method, bodyJson)
    if (raw !== undefined) return raw ?? ROLE_ABSENT
  }
  return absentBridgeEnvelope(role, method)
}
