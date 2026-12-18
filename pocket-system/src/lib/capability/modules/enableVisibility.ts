import { speechTtsBackendShipped } from '../hostPluginBundle.ts'
import { SPEECH_TTS_CLOUD_ID, SPEECH_TTS_SYSTEM_ID } from '../../speech/ondevice/ids.ts'
import type { CapabilityModuleSlot } from './types.ts'

/** System-only builds normalize an empty TTS choice back to system playback. */
export function speechOffChoiceShown(slot: CapabilityModuleSlot): boolean {
  if (slot !== 'tts') return slot === 'asr'
  return speechTtsBackendShipped(SPEECH_TTS_CLOUD_ID) || !speechTtsBackendShipped(SPEECH_TTS_SYSTEM_ID)
}

/**
 * Whether a module row shows its enable switch.
 * The switch already states on/off, so the row status must not repeat it.
 */
export function moduleEnableSwitchShown(input: {
  showEnable: boolean
  showInstall: boolean
  installed: boolean
  downloading: boolean
}): boolean {
  return (
    input.showEnable &&
    (!input.showInstall || (input.installed && !input.downloading))
  )
}
