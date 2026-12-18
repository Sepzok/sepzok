import { resolveFiber } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: 'llm-chat-facade',
  kind: 'llm-provider',
  space: HOST_SPACES.llmChat,
  provides: [HOST_SPACES.llmChat],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.llmFacade.title',
  summaryKey: 'settings.hostPlugin.llmFacade.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false, skipGeneric: true }
