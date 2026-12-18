import { resolveFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: 'video-edit-media3',
  kind: 'capability',
  space: HOST_SPACES.videoEdit,
  provides: [HOST_SPACES.videoEdit],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.videoEditEngine.title',
  summaryKey: 'settings.hostPlugin.videoEditEngine.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
  skipGeneric: true,
}