import { resolveFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: 'cloud-selfhost',
  kind: 'cloud-api',
  space: HOST_SPACES.cloudSelfhost,
  provides: [HOST_SPACES.cloudSelfhost],
  requires: [],
  layer: 'L1',
  titleKey: 'settings.hostPlugin.cloudSelfhost.title',
  summaryKey: 'settings.hostPlugin.cloudSelfhost.summary',
}

export const hostRegistration: HostUnitRegistration = { skipGeneric: true }