import type { ComponentType } from 'react'
import type { EnginePanelProps } from '../../../src/lib/capability/contributions.ts'
import {
  getCapabilityModule,
  isCapabilityModuleEnabled,
} from '../../../src/lib/capability/modules/index.ts'
import { visibleGenerationPurpose } from '../../../src/lib/capability/contributions.ts'
import { loadSpeechOnDevicePrefs } from '../../ondevice-engine-sherpa/web/ondevice/prefs.ts'
import { isEmotionRuntimePack } from '../../ondevice-engine-sherpa/web/ondevice/packs.ts'
import { pluginSupportsTtsEmotion } from '../../../src/lib/speech/ttsEmotions.ts'
import { SpeechSettingsPanel } from './SpeechSettingsPanel.tsx'
import { SpeechSettingsTestSection } from './SpeechSettingsTestSection.tsx'
import { SpeechSettingsVoiceSection } from './SpeechSettingsVoiceSection.tsx'

/** Per-pack / cloud module detail settings — registered on capability modules. */
export function createSpeechModuleItemPanel(
  moduleId: string,
): ComponentType<EnginePanelProps> {
  return function SpeechModuleItemPanel(props: EnginePanelProps) {
    const mod = getCapabilityModule(moduleId)
    if (!mod || (mod.slot !== 'asr' && mod.slot !== 'tts')) return null
    const enabled = isCapabilityModuleEnabled(mod)
    return (
      <>
        {mod.slot === 'tts' && enabled && visibleGenerationPurpose('speech_synthesis') ? (
          <SpeechSettingsVoiceSection
            showEmotionChips={pluginSupportsTtsEmotion(
              loadSpeechOnDevicePrefs().speechTtsPluginId,
            )}
            emotionPreparing={isEmotionRuntimePack(
              loadSpeechOnDevicePrefs().speechTtsPluginId,
            )}
            onOpenInstructPack={
              isEmotionRuntimePack(mod.id)
                ? () => props.onNavigate('speech-emotion-engine')
                : undefined
            }
            onMessage={props.onMessage}
          />
        ) : null}
        {enabled ? <SpeechSettingsTestSection onMessage={props.onMessage} /> : null}
        <SpeechSettingsPanel
          section={mod.slot === 'asr' ? 'input-item' : 'output-item'}
          speechItemId={moduleId}
          onNavigate={props.onNavigate}
          onBack={props.onBack}
          onMessage={props.onMessage}
        />
      </>
    )
  }
}