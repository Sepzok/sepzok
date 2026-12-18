import { useEffect, useState } from 'react'
import type { CapabilityModulePanelSectionProps } from '../../../src/lib/capability/contributions.ts'
import { visibleGenerationPurpose } from '../../../src/lib/capability/contributions.ts'
import { channelBundledGenerationPurpose } from '../../../src/lib/capability/plugins/bundledContributions.ts'
import { SettingsToggleRow } from '../../../src/components/SettingsToggleRow.tsx'
import {
  SPEECH_IO_CHANGE_EVENT,
  loadSpeechIoPrefs,
  saveSpeechIoPrefs,
} from '../../../src/lib/speech/ioPrefs.ts'

function useSpeechIoPrefs(): ReturnType<typeof loadSpeechIoPrefs> {
  const [prefs, setPrefs] = useState(() => loadSpeechIoPrefs())
  useEffect(() => {
    const sync = () => setPrefs(loadSpeechIoPrefs())
    window.addEventListener(SPEECH_IO_CHANGE_EVENT, sync)
    return () => window.removeEventListener(SPEECH_IO_CHANGE_EVENT, sync)
  }, [])
  return prefs
}

export function ModulesHubPreferPlaybackSection({
  t,
  hasCatalogSlot,
}: CapabilityModulePanelSectionProps) {
  const ioPrefs = useSpeechIoPrefs()
  if (
    !hasCatalogSlot('tts') ||
    !channelBundledGenerationPurpose('speech_synthesis') ||
    !visibleGenerationPurpose('speech_synthesis')
  ) {
    return null
  }
  return (
    <SettingsToggleRow
      title={t('settings.speech.preferPlayback')}
      checked={ioPrefs.preferVoicePlayback}
      disabled={!visibleGenerationPurpose('speech_synthesis')}
      onChange={(on) => {
        saveSpeechIoPrefs({
          preferVoicePlayback: on,
          ioAsked: true,
        })
      }}
    />
  )
}