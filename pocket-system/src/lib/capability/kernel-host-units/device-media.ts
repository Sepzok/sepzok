import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  device: 'media',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'device-media',
  kind: 'device-io',
  space: HOST_SPACES.deviceMedia,
  provides: [HOST_SPACES.deviceMedia],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.deviceMedia.title',
  summaryKey: 'settings.hostPlugin.deviceMedia.summary',
}

export const hostRegistration: HostUnitRegistration = {}
