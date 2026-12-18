import { resolveActive } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'share-send',
  kind: 'share',
  space: HOST_SPACES.shareSend,
  provides: [HOST_SPACES.shareSend],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.share.title',
  summaryKey: 'settings.hostPlugin.share.summary',
}

export const hostRegistration: HostUnitRegistration = {}
