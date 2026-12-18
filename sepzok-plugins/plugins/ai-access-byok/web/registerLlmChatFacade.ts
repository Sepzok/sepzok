import { resolveFiber, resolveLlmLocal, watchDeclaredFiber } from '../../../src/lib/capability/hostPluginState.ts'
import { loadSettings } from '../../../src/lib/settings.ts'
import { hostDialogueModel, hostStandardChatModel } from '../../../src/lib/gateway/syncLlm.ts'
import type { ApiSettings } from '../../../src/types.ts'
import {
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../src/lib/capability/context.ts'
import { hostUnitBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { registerSlotBackend, unregisterSlotBackend, HOST_SLOTS } from '../../../src/lib/capability/slots.ts'
import { appendFacadeLog } from '../../../src/lib/capability/facadeLog.ts'
import {
  invokeHostSlot,
  resolveWiredLlmBackendId,
} from '../../../src/lib/capability/slotRouter.ts'

function registerBundled(plugin: HostPluginDefinition): void {
  if (!hostUnitBundled(plugin.id)) return
  registerHostPlugin(plugin)
}

function byokChatBody(
  body: Record<string, unknown>,
  settings: ApiSettings,
): Record<string, unknown> {
  const current = typeof body.model === 'string' ? body.model.trim() : ''
  if (current) return body
  const capability = typeof body.capability === 'string' ? body.capability : ''
  const model =
    capability === 'chat'
      ? hostDialogueModel(settings)
      : hostStandardChatModel(settings)
  if (!model) return body
  return { ...body, model }
}

async function byokChatCompletions(params: {
  settings: ApiSettings
  body: Record<string, unknown>
  signal?: AbortSignal
}): Promise<{ status: number; text: string }> {
  const { settings, body, signal } = params
  const prepared = byokChatBody(body, settings)
  const { resolveByokHttpWire } = await import('../../../src/lib/llm/aiProviders.ts')
  const { protocolWireById } = await import('../../../src/lib/llm/protocolWireRegistry.ts')
  return protocolWireById(resolveByokHttpWire(settings)).post({
    baseUrl: settings.baseUrl,
    apiKey: settings.apiKey,
    body: prepared,
    signal,
  })
}

export function registerLlmChatFacadePlugins(): void {
  registerBundled({
    resolveState: resolveLlmLocal,
    id: 'llm-local',
    kind: 'llm-provider',
    space: HOST_SPACES.llmLocal,
    provides: [HOST_SPACES.llmLocal],
    requires: [],
    slot: { id: HOST_SLOTS.llmChat, policy: 'facade', role: 'backend' },
    layer: 'L1',
    titleKey: 'settings.hostPlugin.llmLocal.title',
    summaryKey: 'settings.hostPlugin.llmLocal.summary',
    readFiberState: (input) =>
      watchDeclaredFiber(resolveLlmLocal, {
        id: 'llm-local',
        kind: 'llm-provider',
        fiberId: 'sepzok-llm',
      })(input),
    catalog: catalogMetaForPluginId('llm-local'),
    contributions: [
      {
        point: 'ai.source',
        id: 'byok',
        pluginId: 'llm-local',
        order: 20,
        aiSource: {
          kind: 'byok',
          titleKey: 'settings.ai.channel.byok',
        },
      },
    ],
    ready: (input) => input.hasLocalLlmKey,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.llmLocal, { id: 'llm-local' })
      registerSlotBackend({
        pluginId: 'llm-local',
        slotId: HOST_SLOTS.llmChat,
        ready: () => Boolean(loadSettings().apiKey?.trim()),
        invoke: async (_method, params) => {
          const p = params as {
            settings: ApiSettings
            body: Record<string, unknown>
            signal?: AbortSignal
          }
          return byokChatCompletions(p)
        },
      })
      ctx.effect(() => () => unregisterSlotBackend('llm-local'))
    },
  } as HostPluginDefinition)

  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'llm-chat-facade',
    kind: 'llm-provider',
    space: HOST_SPACES.llmChat,
    provides: [HOST_SPACES.llmChat],
    requires: [],
    slot: { id: HOST_SLOTS.llmChat, policy: 'facade', role: 'facade' },
    layer: 'L0',
    titleKey: 'settings.hostPlugin.llmFacade.title',
    summaryKey: 'settings.hostPlugin.llmFacade.summary',
    catalog: catalogMetaForPluginId('llm-chat-facade'),
    settingsVisible: false,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.llmChat, {
        chatCompletions: async (params: {
          settings: ApiSettings
          body: Record<string, unknown>
          signal?: AbortSignal
          onThinking?: (cumulative: string) => void
          onContent?: (cumulative: string) => void
        }) => {
          const backendId = resolveWiredLlmBackendId(params.settings)
          const slotId =
            params.settings.aiTransport === 'ondevice'
              ? HOST_SLOTS.chatReply
              : HOST_SLOTS.llmChat
          appendFacadeLog({
            scope: 'routing',
            pluginId: 'llm-chat-facade',
            slotId,
            message: `chatCompletions wired=${backendId} transport=${params.settings.aiTransport}`,
          })
          return invokeHostSlot<{ status: number; text: string }>(
            slotId,
            'chatCompletions',
            params,
            { preferredProviderId: backendId },
          )
        },
      })
    },
  } as HostPluginDefinition)
}