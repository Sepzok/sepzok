import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  device: 'activity',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'device-activity',
  kind: 'device-io',
  space: HOST_SPACES.deviceActivity,
  provides: [HOST_SPACES.deviceActivity],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.deviceActivity.title',
  summaryKey: 'settings.hostPlugin.deviceActivity.summary',
}

export const hostRegistration: HostUnitRegistration = {}
