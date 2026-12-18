import { resolveFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { LAYA_PACK_ROWS } from '../packs.generated.ts'

const pack = LAYA_PACK_ROWS[0]
if (!pack || LAYA_PACK_ROWS.length !== 1) throw new Error('决策模型文件列表不完整。')

export const unitContributes = {
  deviceFit: { abi: ['arm64-v8a'], minTotalRamMb: pack.minTotalRamMb },
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: 'decision-ondevice-ort',
  kind: 'capability',
  space: HOST_SPACES.decisionEngine,
  provides: [HOST_SPACES.decisionEngine],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.decisionOnDeviceEngine.title',
  summaryKey: 'settings.hostPlugin.decisionOnDeviceEngine.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false, skipGeneric: true }
