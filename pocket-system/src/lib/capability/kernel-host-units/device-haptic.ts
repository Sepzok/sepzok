import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  device: 'haptic',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'device-haptic',
  kind: 'device-io',
  space: HOST_SPACES.deviceHaptic,
  provides: [HOST_SPACES.deviceHaptic],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.deviceHaptic.title',
  summaryKey: 'settings.hostPlugin.deviceHaptic.summary',
}

export const hostRegistration: HostUnitRegistration = {}
