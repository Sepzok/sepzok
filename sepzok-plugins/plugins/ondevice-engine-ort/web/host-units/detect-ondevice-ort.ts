import { resolveFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const unitContributes = {
  deviceFit: { abi: ['arm64-v8a'], minTotalRamMb: 2048 },
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: 'detect-ondevice-ort',
  kind: 'capability',
  space: HOST_SPACES.visionDetect,
  provides: [HOST_SPACES.visionDetect],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.detectOnDeviceEngine.title',
  summaryKey: 'settings.hostPlugin.detectOnDeviceEngine.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false, skipGeneric: true }
