import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPluginStateResolver } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import {
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../../src/lib/capability/context.ts'
import { catalogMetaForPluginId } from '../../../../src/lib/capability/hostPluginMeta.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SLOTS, registerSlotBackend, unregisterSlotBackend } from '../../../../src/lib/capability/slots.ts'
import type { SpeechSynthesisInvokeArgs } from '../../../speech-capture/web/gatewaySpeechInvoke.ts'
import { SPEECH_TTS_SYSTEM_ID } from '../../../../src/lib/speech/ondevice/ids.ts'
import { visibleGenerationPurpose } from '../../../../src/lib/capability/contributions.ts'
import { registerCapabilityModule } from '../../../../src/lib/capability/modules/registry.ts'
import { registerBundledSpeechSynthesisListing } from '../../../speech-synthesis/web/host-units/speech-synthesis.ts'
import { speakSystemTts, systemTtsAvailable } from '../systemTtsSpeak.ts'

export const unitContributes = {
  speech: 'tts',
  speechForm: 'system',
}

const resolveSystemTtsState: HostPluginStateResolver = (plugin, input) => {
  const selected = input.speechTtsPluginId || SPEECH_TTS_SYSTEM_ID
  if (selected !== plugin.id) {
    return input.fiberState === 'active' ? 'degraded' : 'pending'
  }
  return 'active'
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveSystemTtsState,
  id: SPEECH_TTS_SYSTEM_ID,
  kind: 'speech-io',
  space: HOST_SPACES.speechTtsSystem,
  provides: [HOST_SPACES.speechTtsSystem],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechTtsSystem.title',
  summaryKey: 'settings.hostPlugin.speechTtsSystem.summary',
}

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  install() {
    registerBundledSpeechSynthesisListing()
    registerCapabilityModule({
      id: SPEECH_TTS_SYSTEM_ID,
      slot: 'tts',
      titleKey: 'settings.hostPlugin.speechTtsSystem.title',
      install: 'none',
      source: 'official',
      visible: () => visibleGenerationPurpose('speech_synthesis'),
    })
    const meta = hostPlugin
    registerHostPlugin({
      ...meta,
      catalog: catalogMetaForPluginId(meta.id),
      settingsVisible: true,
      slot: { id: HOST_SLOTS.speechTts, policy: 'facade', role: 'backend' },
      ready: () => systemTtsAvailable(),
      apply: (ctx) => {
        ctx.provide(meta.space, { id: meta.id })
        registerSlotBackend({
          pluginId: meta.id,
          slotId: HOST_SLOTS.speechTts,
          ready: () => systemTtsAvailable(),
          invoke: async (_method, params) => {
            const args = params as SpeechSynthesisInvokeArgs
            const text = String(args.text || '').trim()
            if (!text) throw new Error('朗读文本为空')
            if (args.play === true) {
              await speakSystemTts(text, { speed: args.speed })
              return {
                audioBase64: '',
                mimeType: 'audio/wav',
                spoken: true,
              }
            }
            throw new Error('系统朗读仅支持直接播放')
          },
        })
        ctx.effect(() => () => unregisterSlotBackend(meta.id))
      },
    } as HostPluginDefinition)
  },
}
