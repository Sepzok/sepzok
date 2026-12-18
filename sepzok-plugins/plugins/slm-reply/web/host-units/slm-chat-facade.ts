import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const slmReplyContributions: HostContribution[] = [
  {
    point: 'ai.generation',
    id: 'slm.reply',
    pluginId: 'slm-chat-facade',
    order: 15,
    aiGeneration: {
      capabilityId: 'ondevice.llm',
      purposeId: 'slm',
      hubGroup: 'dialogue',
      visibleWhenRegistered: true,
    },
  },
]

export const hostPlugin: HostPlugin = {
  resolveState: resolveFiber,
  id: 'slm-chat-facade',
  kind: 'llm-provider',
  space: HOST_SPACES.chatReply,
  provides: [HOST_SPACES.chatReply],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.slmFacade.title',
  summaryKey: 'settings.hostPlugin.slmFacade.summary',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
  skipGeneric: true,
  contributions: slmReplyContributions,
}
