import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerLanBridge } from '../../../../src/lib/lanBridge.ts'
import {
  handleLanBridgeRequest,
  isLanBridgeRequest,
  subscribeLanHostEvents,
} from '../session.ts'
import { messages } from '../i18n/index.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'lan-core',
  kind: 'capability',
  space: HOST_SPACES.lanRooms,
  provides: [HOST_SPACES.lanRooms],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.lanRooms.title',
  summaryKey: 'settings.hostPlugin.lanRooms.summary',
}

export const hostRegistration: HostUnitRegistration = {
  messages,
  install() {
    registerLanBridge({
      handleLanBridgeRequest,
      isLanBridgeRequest,
      subscribeLanHostEvents,
    })
  },
}
