import {
  loadSpeechOnDevicePrefs,
  saveSpeechOnDevicePrefs,
  type SpeechOnDevicePrefs,
} from './speechBridge.generated.ts'

export const TTS_SPEED_MIN = 0.5
export const TTS_SPEED_MAX = 2
export const TTS_SPEED_DEFAULT = 1

export function clampTtsSpeed(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n)) return TTS_SPEED_DEFAULT
  return Math.min(TTS_SPEED_MAX, Math.max(TTS_SPEED_MIN, n))
}

export function parseOptionalTtsSpeed(raw: unknown): number | undefined {
  if (raw == null || raw === '') return undefined
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n)) return undefined
  return clampTtsSpeed(n)
}

export function selectedTtsSpeed(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  pluginId: string = prefs.speechTtsPluginId,
): number {
  const stored = prefs.speechTtsSpeedByPlugin?.[pluginId]
  if (typeof stored !== 'number' || !Number.isFinite(stored)) return TTS_SPEED_DEFAULT
  return clampTtsSpeed(stored)
}

export function saveTtsSpeed(speed: number, pluginId?: string): number {
  const prefs = loadSpeechOnDevicePrefs()
  const id = pluginId || prefs.speechTtsPluginId
  const next = clampTtsSpeed(speed)
  saveSpeechOnDevicePrefs({
    speechTtsSpeedByPlugin: {
      ...(prefs.speechTtsSpeedByPlugin || {}),
      [id]: next,
    },
  })
  return next
}

export function speedArgForTtsInvoke(
  speed: number | undefined,
  pluginId: string = loadSpeechOnDevicePrefs().speechTtsPluginId,
): number {
  if (speed != null) return clampTtsSpeed(speed)
  return selectedTtsSpeed(loadSpeechOnDevicePrefs(), pluginId)
}

/** Doubao `speech_rate`: 0.5 → -50, 1 → omit/0, 2 → 100. */
export function doubaoSpeechRateFromSpeed(speed: number | undefined): number | undefined {
  if (speed == null) return undefined
  const clamped = clampTtsSpeed(speed)
  if (clamped === TTS_SPEED_DEFAULT) return undefined
  return Math.round((clamped - 1) * 100)
}
