import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  device: 'wake',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'device-wake',
  kind: 'device-io',
  space: HOST_SPACES.deviceWake,
  provides: [HOST_SPACES.deviceWake],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.deviceWake.title',
  summaryKey: 'settings.hostPlugin.deviceWake.summary',
}

export const hostRegistration: HostUnitRegistration = {}
