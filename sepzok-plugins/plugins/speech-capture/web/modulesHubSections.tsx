import { useEffect, useState } from 'react'
import type { CapabilityModulePanelSectionProps } from '../../../src/lib/capability/contributions.ts'
import { SettingsGroup } from '../../../src/components/SettingsGroup.tsx'
import { SettingsNavRow } from '../../../src/components/SettingsNavRow.tsx'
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

export function ModulesHubPreferVoiceSection({
  t,
  hasCatalogSlot,
}: CapabilityModulePanelSectionProps) {
  const ioPrefs = useSpeechIoPrefs()
  if (!hasCatalogSlot('asr')) return null
  return (
    <SettingsToggleRow
      title={t('settings.speech.preferInput')}
      checked={ioPrefs.preferVoiceInput}
      onChange={(on) => {
        saveSpeechIoPrefs({
          preferVoiceInput: on,
          ioAsked: true,
        })
      }}
    />
  )
}

export function ModulesHubMicNavSection({
  onNavigate,
  t,
}: CapabilityModulePanelSectionProps) {
  return (
    <SettingsGroup>
      <SettingsNavRow
        title={t('settings.speech.micLevel')}
        onClick={() => onNavigate('speech-mic')}
      />
    </SettingsGroup>
  )
}