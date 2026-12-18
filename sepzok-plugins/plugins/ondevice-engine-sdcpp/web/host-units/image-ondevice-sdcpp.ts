import { resolveFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const unitContributes = {
  deviceFit: { abi: ['arm64-v8a'], minTotalRamMb: 6144 },
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: 'image-ondevice-sdcpp',
  kind: 'capability',
  space: HOST_SPACES.imageOnDevice,
  provides: [HOST_SPACES.imageOnDevice],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.imageOnDeviceEngine.title',
  summaryKey: 'settings.hostPlugin.imageOnDeviceEngine.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false, skipGeneric: true }
