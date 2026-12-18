import type { SpeechRecognizeInvokeArgs } from './gatewaySpeechInvoke.ts'
import {
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../src/lib/capability/context.ts'
import { HOST_PLUGINS, HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { hostUnitBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { HOST_SLOTS } from '../../../src/lib/capability/slots.ts'
import { resolveWiredSpeechAsrBackendId } from '../../../src/lib/capability/slotRouter.ts'
import { speechAsrFacadeContributions } from './host-units/speech-asr-facade.ts'
import { registerSpeechCaptureModulePanels } from './registerSpeechCaptureModulePanels.ts'

function speechMeta(id: string) {
  const found = HOST_PLUGINS.find((p) => p.id === id)
  if (!found) throw new Error(`missing HOST_PLUGINS entry: ${id}`)
  return found
}

export function registerSpeechAsrFacade(): void {
  registerSpeechCaptureModulePanels()
  if (!hostUnitBundled('speech-asr-facade')) return
  const asrFacade = speechMeta('speech-asr-facade')
  registerHostPlugin({
    ...asrFacade,
    catalog: catalogMetaForPluginId('speech-asr-facade'),
    settingsVisible: false,
    contributions: speechAsrFacadeContributions,
    slot: { id: HOST_SLOTS.speechAsr, policy: 'facade', role: 'facade' },
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.speechAsr, {
        recognize: async (params: SpeechRecognizeInvokeArgs) => {
          const { invokeHostSlot } = await import('../../../src/lib/capability/slotRouter.ts')
          return invokeHostSlot<{ text: string; utterances?: unknown[] }>(
            HOST_SLOTS.speechAsr,
            'recognize',
            params,
            { preferredProviderId: resolveWiredSpeechAsrBackendId() },
          )
        },
      })
    },
  } as HostPluginDefinition)
}