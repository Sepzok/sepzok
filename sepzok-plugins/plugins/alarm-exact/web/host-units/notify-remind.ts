import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'notify-remind',
  kind: 'notify',
  space: HOST_SPACES.notifyRemind,
  provides: [HOST_SPACES.notifyRemind],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.remind.title',
  summaryKey: 'settings.hostPlugin.remind.summary',
}

export const hostRegistration: HostUnitRegistration = {}
