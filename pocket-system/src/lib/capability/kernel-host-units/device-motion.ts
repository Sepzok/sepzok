import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  device: 'motion',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'device-motion',
  kind: 'device-io',
  space: HOST_SPACES.deviceMotion,
  provides: [HOST_SPACES.deviceMotion],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.deviceMotion.title',
  summaryKey: 'settings.hostPlugin.deviceMotion.summary',
}

export const hostRegistration: HostUnitRegistration = {}
