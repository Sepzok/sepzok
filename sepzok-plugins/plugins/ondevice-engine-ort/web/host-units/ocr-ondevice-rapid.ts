import { resolveFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const unitContributes = {
  deviceFit: { abi: ['arm64-v8a'], minTotalRamMb: 2048 },
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: 'ocr-ondevice-rapid',
  kind: 'capability',
  space: HOST_SPACES.visionOcr,
  provides: [HOST_SPACES.visionOcr],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.ocrOnDeviceEngine.title',
  summaryKey: 'settings.hostPlugin.ocrOnDeviceEngine.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false, skipGeneric: true }
