import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import {
  getRegisteredHostPlugin,
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../../src/lib/capability/context.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { visibleGenerationPurpose } from '../../../../src/lib/capability/contributions.ts'
import { registerCapabilityModule } from '../../../../src/lib/capability/modules/registry.ts'
import { SPEECH_TTS_CLOUD_ID } from '../../../../src/lib/speech/ondevice/ids.ts'
import { createSpeechModuleItemPanel } from '../../../speech-capture/web/speechModuleItemPanel.tsx'
import { modulesHubNavContribution } from '../../../speech-capture/web/modulesHubNavContribution.ts'

const SPEECH_SYNTHESIS_PLUGIN_ID = 'speech-synthesis'

export function speechSynthesisContribution(
  visibleWhenRegistered = false,
): HostContribution {
  return {
    point: 'ai.generation',
    id: 'speech.synthesis',
    pluginId: SPEECH_SYNTHESIS_PLUGIN_ID,
    order: 40,
    aiGeneration: {
      capabilityId: 'speech.synthesis',
      purposeId: 'speech_synthesis',
      categoryId: 'audio',
      categoryLabelKey: 'settings.ai.category.audio',
      hubGroup: 'voice',
      visibleWhenRegistered,
      ideas: [
        {
          id: 'speech_synthesis',
          group: 'speaker',
          lane: 'device',
          titleKey: 'studio.createIm.capability.speech_synthesis',
        },
        {
          id: 'speech_synthesis_online',
          group: 'speaker',
          lane: 'network',
          titleKey: 'studio.createIm.capability.speech_synthesis_online',
        },
      ],
    },
  }
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: SPEECH_SYNTHESIS_PLUGIN_ID,
  kind: 'capability',
  space: 'speech.synthesis',
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.ai.capability.speech_synthesis',
  summaryKey: 'settings.ai.capability.speech_synthesis',
  catalogVisible: () => false,
}

/**
 * Channels that already bundle cloud or on-device speech call this so the
 * settings row stays when this unit itself is not in that bundle.
 * A later registration of the same id replaces this listing.
 */
export function registerBundledSpeechSynthesisListing(): void {
  if (getRegisteredHostPlugin(SPEECH_SYNTHESIS_PLUGIN_ID)) return
  registerHostPlugin({
    ...hostPlugin,
    settingsVisible: false,
    ready: () => false,
    apply: () => {},
    contributions: [speechSynthesisContribution(true)],
  } as HostPluginDefinition)
}


export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
  install() {
    registerBundledSpeechSynthesisListing()
    registerCapabilityModule({
      id: SPEECH_TTS_CLOUD_ID,
      slot: 'tts',
      titleKey: 'settings.speech.cloudTtsTitle',
      install: 'none',
      source: 'official',
      needsSignIn: true,
      visible: () => visibleGenerationPurpose('speech_synthesis'),
      settingsPanel: createSpeechModuleItemPanel(SPEECH_TTS_CLOUD_ID),
    })
  },
  contributions: [
    speechSynthesisContribution(),
    modulesHubNavContribution(SPEECH_SYNTHESIS_PLUGIN_ID),
  ],
}
