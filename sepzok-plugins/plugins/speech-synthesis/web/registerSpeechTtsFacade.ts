import type {
  SpeechSynthesisInvokeArgs,
  SpeechSynthesisResult,
} from '../../speech-capture/web/gatewaySpeechInvoke.ts'
import {
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../src/lib/capability/context.ts'
import { HOST_PLUGINS, HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { hostUnitBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { HOST_SLOTS } from '../../../src/lib/capability/slots.ts'
import { resolveWiredSpeechTtsBackendId } from '../../../src/lib/capability/slotRouter.ts'
import { speechTtsFacadeContributions } from './host-units/speech-tts-facade.ts'
import { registerSpeechSynthesisModulePanels } from './registerSpeechSynthesisModulePanels.ts'

function speechMeta(id: string) {
  const found = HOST_PLUGINS.find((p) => p.id === id)
  if (!found) throw new Error(`missing HOST_PLUGINS entry: ${id}`)
  return found
}

export function registerSpeechTtsFacade(): void {
  registerSpeechSynthesisModulePanels()
  if (!hostUnitBundled('speech-tts-facade')) return
  const ttsFacade = speechMeta('speech-tts-facade')
  registerHostPlugin({
    ...ttsFacade,
    catalog: catalogMetaForPluginId('speech-tts-facade'),
    settingsVisible: false,
    contributions: speechTtsFacadeContributions,
    slot: { id: HOST_SLOTS.speechTts, policy: 'facade', role: 'facade' },
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.speechTts, {
        speak: async (params: SpeechSynthesisInvokeArgs) => {
          const { invokeHostSlot } = await import('../../../src/lib/capability/slotRouter.ts')
          return invokeHostSlot<SpeechSynthesisResult>(HOST_SLOTS.speechTts, 'speak', params, {
            preferredProviderId: resolveWiredSpeechTtsBackendId(),
          })
        },
      })
    },
  } as HostPluginDefinition)
}