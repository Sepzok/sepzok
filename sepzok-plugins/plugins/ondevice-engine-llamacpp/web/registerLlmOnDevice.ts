import { resolveLlmOndevice } from '../../../src/lib/capability/hostPluginState.ts'
import { resolveAndAutoStartOnDeviceLlm } from '../../../src/lib/llm/ondevice/autostart.ts'
import { canUseOnDeviceLlm, chatOnDeviceLlm } from '../../../src/lib/llm/ondevice/infer.ts'
import { isOnDeviceCapabilityTier } from '../../../src/lib/llm/ondevice/tiers.ts'
import { measureOnDeviceUsage } from '../../../src/lib/llm/tokenSpeed.ts'
import {
  nCtxForDevice,
  onDevicePageOutputCap,
} from '../../../src/lib/llm/ondevice/catalog.ts'
import {
  loadOnDeviceLlmPrefs,
  ONDEVICE_IMPORTED_MODEL_ID,
} from '../../../src/lib/llm/ondevice/prefs.ts'
import { readOnDeviceMemoryStatus } from '../../../src/lib/ondevice/memory.ts'
import {
  compactToolsFromBody,
  insertToolsBeforeLastUser,
  onDeviceChatResponseJson,
  parseOnDeviceToolCalls,
  resolveOnDeviceToolsPrompt,
} from '../../../src/lib/llm/ondevice/toolCall.ts'
import { registerHostPlugin, type HostPluginDefinition } from '../../../src/lib/capability/context.ts'
import { registerCapabilityModule } from '../../../src/lib/capability/modules/registry.ts'
import { onDeviceEnginesOn, playerBootOn } from '../../../src/lib/capability/query.ts'
import { hostUnitBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { HOST_SLOTS, registerSlotBackend, unregisterSlotBackend } from '../../../src/lib/capability/slots.ts'
import { ondeviceEngineByModality } from '../../../src/lib/capability/ondeviceEngines.generated.ts'
import { LLM_ENGINE_PACK_ID } from '../../../src/lib/llm/ondevice/engine.ts'
import { LlmEnginePanel } from './enginePanel.ts'

export function registerLlmOnDeviceLlamacpp(): void {
  const llmEngine = ondeviceEngineByModality('llm')
  if (!hostUnitBundled(llmEngine.slotBackendId)) return
  registerCapabilityModule({
    id: ONDEVICE_IMPORTED_MODEL_ID,
    slot: 'llm',
    titleKey: 'settings.ondevice.model.imported.title',
    install: 'pack',
    packId: ONDEVICE_IMPORTED_MODEL_ID,
    source: 'official',
    dependsOnPackIds: [LLM_ENGINE_PACK_ID],
    visible: () =>
      onDeviceEnginesOn() &&
      !playerBootOn() &&
      loadOnDeviceLlmPrefs().installedModelIds.includes(ONDEVICE_IMPORTED_MODEL_ID),
  })
  registerHostPlugin({
    resolveState: resolveLlmOndevice,
    id: llmEngine.slotBackendId,
    kind: 'llm-provider',
    space: HOST_SPACES.chatOnDevice,
    provides: [HOST_SPACES.chatOnDevice],
    requires: [],
    slot: { id: HOST_SLOTS.chatReply, policy: 'facade', role: 'backend' },
    layer: 'L0',
    titleKey: 'settings.hostPlugin.llmOnDevice.title',
    summaryKey: 'settings.hostPlugin.llmOnDevice.summary',
    fiberId: 'sepzok-reply',
    llmForm: 'ondevice',
    backendId: llmEngine.backendId,
    need: 'chat',
    weightKind: llmEngine.format,
    catalog: catalogMetaForPluginId(llmEngine.slotBackendId),
    contributions: [
      {
        point: 'ai.source',
        id: 'ondevice',
        pluginId: llmEngine.slotBackendId,
        order: 30,
        aiSource: {
          kind: 'ondevice',
          titleKey: 'settings.hostPlugin.llmOnDevice.title',
        },
      },
      {
        point: 'ondevice.engine',
        id: LLM_ENGINE_PACK_ID,
        pluginId: llmEngine.slotBackendId,
        order: 30,
        onDeviceEngine: {
          packId: LLM_ENGINE_PACK_ID,
          modality: 'llm',
          titleKey: 'settings.ondevice.engine',
          installedKey: 'settings.ondevice.engineInstalled',
          removeConfirmKey: 'settings.modules.removeBody',
          openPage: 'modules-item',
          Panel: LlmEnginePanel,
        },
      },
    ],
    ready: (input) =>
      canUseOnDeviceLlm() && input.installedLlmModelIds.length > 0,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.chatOnDevice, { id: llmEngine.slotBackendId })
      registerSlotBackend({
        pluginId: llmEngine.slotBackendId,
        slotId: HOST_SLOTS.chatReply,
        ready: () =>
          canUseOnDeviceLlm() &&
          loadOnDeviceLlmPrefs().installedModelIds.length > 0,
        invoke: async (_method, params) => {
          const p = params as { body: Record<string, unknown> }
          const rawMessages = Array.isArray(p.body.messages) ? p.body.messages : []
          const toolDefs = compactToolsFromBody(p.body.tools)
          const messages = insertToolsBeforeLastUser(
            rawMessages as Array<{ role?: string; content?: unknown }>,
            resolveOnDeviceToolsPrompt(p.body, toolDefs),
          )
          const requestedModelId =
            typeof p.body.model === 'string' ? p.body.model : ''
          const requestedTier =
            typeof p.body.tier === 'string' ? p.body.tier.trim() : ''
          if (requestedTier && !isOnDeviceCapabilityTier(requestedTier)) {
            return {
              status: 400,
              text: JSON.stringify({ error: '档位无效' }),
            }
          }
          let text = ''
          let chatDeviceName: string | undefined
          let tokenCount = 0
          let firstTokenAt = 0
          let lastTokenAt = 0
          try {
            const started = await resolveAndAutoStartOnDeviceLlm(
              requestedModelId,
              HOST_SLOTS.chatReply,
              requestedTier,
            )
            if (requestedTier && !started.modelId) {
              return {
                status: 404,
                text: JSON.stringify({ error: '还没有这个档位的本机模型。' }),
              }
            }
            const modelId = started.modelId || requestedModelId
            const ramMb = readOnDeviceMemoryStatus()?.totalRamMb ?? 0
            const hardCap = onDevicePageOutputCap(nCtxForDevice(ramMb, modelId))
            const maxTokens = Math.min(Number(p.body.max_tokens) || 256, hardCap)
            const chatOut = await chatOnDeviceLlm({
              messages: messages as Array<{ role: string; content: string }>,
              maxTokens,
              modelId,
              onToken: () => {
                tokenCount += 1
                const now = Date.now()
                if (!firstTokenAt) firstTokenAt = now
                lastTokenAt = now
              },
            })
            text = chatOut.text
            chatDeviceName = chatOut.deviceName
          } catch (err) {
            return {
              status: 500,
              text: JSON.stringify({
                error: err instanceof Error ? err.message : 'ondevice failed',
              }),
            }
          }
          const toolCalls = parseOnDeviceToolCalls(text)
          const usage = measureOnDeviceUsage({
            tokenCount,
            firstTokenAt,
            lastTokenAt,
          })
          const payload = JSON.parse(
            onDeviceChatResponseJson(text, toolCalls, usage ?? undefined),
          ) as Record<string, unknown>
          if (typeof chatDeviceName === 'string' && chatDeviceName.trim()) {
            payload.deviceName = chatDeviceName.trim()
          }
          return {
            status: 200,
            text: JSON.stringify(payload),
          }
        },
      })
      ctx.effect(() => () => unregisterSlotBackend(llmEngine.slotBackendId))
    },
  } as HostPluginDefinition)
}