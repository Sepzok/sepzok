import type { OnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import type { SpeechOnDevicePrefs } from '../speech/speechBridge.generated.ts'
import type { ApiSettings } from '../../types.ts'

export type RuntimeFieldConnection = {
  id?: string
  type?: string
  provider?: string
  enabled?: boolean
}

/** One settings and prefs snapshot shared by every runtime-field reader. */
export type RuntimeFieldContext = {
  connections: RuntimeFieldConnection[]
  settings: ApiSettings
  speech: SpeechOnDevicePrefs
  ondevice: OnDeviceLlmPrefs
}
