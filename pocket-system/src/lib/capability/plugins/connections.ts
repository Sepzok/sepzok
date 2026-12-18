/** permanent kernel bootstrap — connection instances adopt + reconcile from gateway snapshot. */
import { resolveFiber, watchDeclaredFiber } from '../hostPluginState.ts'
import type { GatewayConnectionInfo } from '../../gateway/types'
import {
  getRegisteredHostPlugin,
  listRegisteredHostPlugins,
  registerHostPlugin,
  unregisterHostPlugin,
} from '../context.ts'
import {
  collectHostRuntimeInput,
  rememberGatewayGrants,
  rememberHostConnections,
} from '../input.ts'
import { reconcileHostPlugins } from '../reconcile.ts'
import { HOST_SPACES } from '../hostSpaces.ts'
import {
  isHttpCapabilityConnection,
  isMcpCapabilityConnection,
} from '../hostPluginConnections.ts'

/**
 * Unpaired settings clears via a dedicated effect. While paired, only adopt after
 * fetchGatewayConfig sets fetched — never on the pair transition frame where
 * connections are still [].
 */
export function shouldAdoptConnectionSnapshot(input: {
  paired: boolean
  fetched: boolean
}): boolean {
  if (!input.paired) return false
  return input.fetched
}

export function adoptHostConnections(
  connections: GatewayConnectionInfo[],
  grants: import('../../gateway/types.ts').GatewayGrant[] = [],
): void {
  rememberHostConnections(connections)
  rememberGatewayGrants(grants)
  syncConnectionPluginInstances(connections)
  reconcileHostPlugins(collectHostRuntimeInput(connections))
}

function instanceId(kind: 'http' | 'mcp', connectionId: string): string {
  return `conn-${kind}:${connectionId}`
}

export function syncConnectionPluginInstances(
  connections: GatewayConnectionInfo[],
): void {
  const keep = new Set<string>()
  for (const connection of connections) {
    const mcp = isMcpCapabilityConnection(connection)
    const http = isHttpCapabilityConnection(connection)
    if (!http && !mcp) continue
    const kind = mcp ? 'mcp' : 'http'
    const id = instanceId(kind, connection.id)
    keep.add(id)
    if (getRegisteredHostPlugin(id)) continue
    const space = kind === 'mcp' ? HOST_SPACES.mcp : HOST_SPACES.http
    registerHostPlugin({
      resolveState: resolveFiber,
      id,
      kind: 'capability',
      space,
      provides: [space],
      requires: [],
      layer: 'L1',
      titleKey:
        kind === 'mcp'
          ? 'settings.hostPlugin.mcp.title'
          : 'settings.hostPlugin.http.title',
      summaryKey:
        kind === 'mcp'
          ? 'settings.hostPlugin.mcp.summary'
          : 'settings.hostPlugin.http.summary',
      readFiberState: (input) =>
        watchDeclaredFiber(resolveFiber, {
          id,
          kind: 'capability',
          fiberId: connection.id,
          connectionKind: kind,
        })(input),
      source: 'gateway',
      settingsVisible: true,
      ready: (input) =>
        input.connections.some(
          (row) =>
            row.id === connection.id &&
            row.enabled !== false &&
            (kind === 'mcp'
              ? isMcpCapabilityConnection(row)
              : isHttpCapabilityConnection(row)),
        ),
      apply: (ctx) => {
        ctx.provide(space, { connectionId: connection.id })
      },
    })
  }
  for (const plugin of listRegisteredHostPlugins()) {
    if (!plugin.id.startsWith('conn-http:') && !plugin.id.startsWith('conn-mcp:')) continue
    if (keep.has(plugin.id)) continue
    unregisterHostPlugin(plugin.id)
  }
}
