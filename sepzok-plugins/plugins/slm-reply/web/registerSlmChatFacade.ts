import { resolveFiber } from '../../../src/lib/capability/hostPluginState.ts'
import {
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../src/lib/capability/context.ts'
import { hostUnitBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { HOST_SLOTS } from '../../../src/lib/capability/slots.ts'
import { appendFacadeLog } from '../../../src/lib/capability/facadeLog.ts'
import {
  invokeHostSlot,
  resolveWiredSlmBackendId,
} from '../../../src/lib/capability/slotRouter.ts'
import { slmReplyContributions } from './host-units/slm-chat-facade.ts'

export function registerSlmChatFacade(): void {
  if (!hostUnitBundled('slm-chat-facade')) return

  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'slm-chat-facade',
    kind: 'llm-provider',
    space: HOST_SPACES.chatReply,
    provides: [HOST_SPACES.chatReply],
    requires: [],
    slot: { id: HOST_SLOTS.chatReply, policy: 'facade', role: 'facade' },
    layer: 'L0',
    titleKey: 'settings.hostPlugin.slmFacade.title',
    summaryKey: 'settings.hostPlugin.slmFacade.summary',
    catalog: catalogMetaForPluginId('slm-chat-facade'),
    settingsVisible: false,
    contributions: slmReplyContributions,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.chatReply, {
        chatCompletions: async (params: {
          body: Record<string, unknown>
          signal?: AbortSignal
        }) => {
          const backendId = resolveWiredSlmBackendId()
          appendFacadeLog({
            scope: 'routing',
            pluginId: 'slm-chat-facade',
            slotId: HOST_SLOTS.chatReply,
            message: `chatCompletions wired=${backendId}`,
          })
          return invokeHostSlot<{ status: number; text: string }>(
            HOST_SLOTS.chatReply,
            'chatCompletions',
            params,
            { preferredProviderId: backendId },
          )
        },
      })
    },
  } as HostPluginDefinition)
}