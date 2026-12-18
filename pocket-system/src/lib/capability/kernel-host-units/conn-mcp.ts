import { resolveMcpConnection, watchDeclaredFiber } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  connectionKind: 'mcp',
  capabilityPackageId: 'template-mcp',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveMcpConnection,
  id: 'conn-mcp',
  kind: 'capability',
  space: HOST_SPACES.mcp,
  provides: [HOST_SPACES.mcp],
  requires: [],
  layer: 'L1',
  titleKey: 'settings.hostPlugin.mcp.title',
  summaryKey: 'settings.hostPlugin.mcp.summary',
  readFiberState: (input) => watchDeclaredFiber(resolveMcpConnection, { id: 'conn-mcp', kind: 'capability', connectionKind: 'mcp' })(input),
}

export const hostRegistration: HostUnitRegistration = {
  ready(input, gates) {
    return input.connections.some((connection) => gates.mcpConnection(connection))
  },
}
