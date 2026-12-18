import { t } from '../i18n/runtime.ts'
import {
  loadSpeechOnDevicePrefs,
  saveSpeechOnDevicePrefs,
  type SpeechOnDevicePrefs,
} from './speechBridge.generated.ts'

export const TTS_STYLE_MAX_CHARS = 200

// Lazy for cyclic module evaluation (speech units declare at import time);
// see ttsEmotions.ts.
var stylePluginIds: Set<string> | undefined
function styleIds(): Set<string> {
  return (stylePluginIds ??= new Set<string>())
}

/** A speech unit that can take a style line registers its own id. */
export function declareTtsStyle(pluginId: string): void {
  const id = pluginId.trim()
  if (!id) throw new Error('tts style plugin id missing')
  styleIds().add(id)
}

export function pluginSupportsTtsStyle(pluginId: string): boolean {
  return styleIds().has(pluginId)
}

/** Empty → undefined (omit). Non-empty over limit → throw. */
export function parseTtsStyle(raw: unknown): string | undefined {
  const text = String(raw || '').trim()
  if (!text) return undefined
  if (text.length > TTS_STYLE_MAX_CHARS) {
    throw Object.assign(new Error(t('settings.speech.style.tooLong')), {
      status: 400,
      code: 'style_too_long',
    })
  }
  return text
}

export function selectedTtsStyle(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  pluginId: string = prefs.speechTtsPluginId,
): string {
  if (!pluginSupportsTtsStyle(pluginId)) return ''
  return prefs.speechTtsStyleByPlugin?.[pluginId]?.trim() || ''
}

export function saveTtsStyle(style: string): string {
  const prefs = loadSpeechOnDevicePrefs()
  const pluginId = prefs.speechTtsPluginId
  if (!pluginSupportsTtsStyle(pluginId)) {
    throw new Error(t('settings.speech.style.unsupported'))
  }
  const next = parseTtsStyle(style) || ''
  const map = { ...(prefs.speechTtsStyleByPlugin || {}) }
  if (next) map[pluginId] = next
  else delete map[pluginId]
  saveSpeechOnDevicePrefs({ speechTtsStyleByPlugin: map })
  return selectedTtsStyle(loadSpeechOnDevicePrefs(), pluginId)
}

export function styleArgForTtsInvoke(
  style: string | undefined,
  pluginId: string = loadSpeechOnDevicePrefs().speechTtsPluginId,
): string | undefined {
  const explicit = String(style || '').trim()
  if (explicit) {
    const parsed = parseTtsStyle(explicit)
    if (!pluginSupportsTtsStyle(pluginId)) {
      throw new Error(t('settings.speech.style.unsupported'))
    }
    return parsed
  }
  if (!pluginSupportsTtsStyle(pluginId)) return undefined
  return selectedTtsStyle(loadSpeechOnDevicePrefs(), pluginId) || undefined
}
