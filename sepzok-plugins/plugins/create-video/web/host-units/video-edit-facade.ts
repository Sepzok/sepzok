import { resolveFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: 'video-edit-facade',
  kind: 'capability',
  space: HOST_SPACES.videoEdit,
  provides: [HOST_SPACES.videoEdit],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.videoEdit.title',
  summaryKey: 'settings.hostPlugin.videoEdit.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
  skipGeneric: true,
}