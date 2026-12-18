import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const unitContributes = {
  resident: true,
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'cloud-api-facade',
  kind: 'cloud-api',
  space: HOST_SPACES.cloudApi,
  provides: [HOST_SPACES.cloudApi],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.cloudFacade.title',
  summaryKey: 'settings.hostPlugin.cloudFacade.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false, skipGeneric: true }
