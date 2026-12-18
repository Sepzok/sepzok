import { resolveFiber } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'
import { ondeviceKernelFacadeId } from '../ondeviceEngines.generated.ts'
import { HOST_SLOTS } from '../slots.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: ondeviceKernelFacadeId(HOST_SLOTS.decisionEngine),
  kind: 'capability',
  space: HOST_SPACES.decisionEngine,
  provides: [HOST_SPACES.decisionEngine],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.decisionOnDevice.title',
  summaryKey: 'settings.hostPlugin.decisionOnDevice.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false, skipGeneric: true }
