import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'light-app-runtime',
  kind: 'light-app-runtime',
  space: HOST_SPACES.lightApp,
  provides: [HOST_SPACES.lightApp],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.lightApp.title',
  summaryKey: 'settings.hostPlugin.lightApp.summary',
}

export const hostRegistration: HostUnitRegistration = {}
