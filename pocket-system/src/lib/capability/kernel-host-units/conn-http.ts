import { resolveHttpConnection, watchDeclaredFiber } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  connectionKind: 'http',
  capabilityPackageId: 'template-http-json',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveHttpConnection,
  id: 'conn-http',
  kind: 'capability',
  space: HOST_SPACES.http,
  provides: [HOST_SPACES.http],
  requires: [],
  layer: 'L1',
  titleKey: 'settings.hostPlugin.http.title',
  summaryKey: 'settings.hostPlugin.http.summary',
  readFiberState: (input) => watchDeclaredFiber(resolveHttpConnection, { id: 'conn-http', kind: 'capability', connectionKind: 'http' })(input),
}

export const hostRegistration: HostUnitRegistration = {
  ready(input, gates) {
    return input.connections.some((connection) => gates.httpConnection(connection))
  },
}
