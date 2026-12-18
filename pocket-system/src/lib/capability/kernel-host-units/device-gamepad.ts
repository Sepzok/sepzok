import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  device: 'gamepad',
}

/** Connection registry only; gamepad.bridge is provided by the installed bridge plugin. */
export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'device-gamepad',
  kind: 'device-io',
  space: HOST_SPACES.deviceGamepad,
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.deviceGamepad.title',
  summaryKey: 'settings.hostPlugin.deviceGamepad.summary',
}

export const hostRegistration: HostUnitRegistration = {}
