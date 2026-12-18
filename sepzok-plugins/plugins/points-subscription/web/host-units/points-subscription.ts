import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'points-subscription',
  kind: 'capability',
  space: 'points.subscription',
  provides: ['points.subscription'],
  requires: ['points-quota'],
  layer: 'L0',
  titleKey: 'studio.points.subscribeTitle',
  summaryKey: 'studio.points.subscribeTitle',
  catalogVisible: () => false,
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
}