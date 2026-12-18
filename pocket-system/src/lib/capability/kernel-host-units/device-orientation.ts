import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  device: 'orientation',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'device-orientation',
  kind: 'device-io',
  space: HOST_SPACES.deviceOrientation,
  provides: [HOST_SPACES.deviceOrientation],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.deviceOrientation.title',
  summaryKey: 'settings.hostPlugin.deviceOrientation.summary',
}

export const hostRegistration: HostUnitRegistration = {}
