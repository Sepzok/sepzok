import { t } from '../i18n/runtime.ts'
import { getSpeechPack } from './speechBridge.generated.ts'
import {
  loadSpeechOnDevicePrefs,
  saveSpeechOnDevicePrefs,
  type SpeechOnDevicePrefs,
} from './speechBridge.generated.ts'

export const TTS_EMOTION_IDS = [
  'happy',
  'sad',
  'angry',
  'surprised',
  'fearful',
  'disgusted',
  'excited',
  'coldness',
  'neutral',
] as const

export type TtsEmotionId = (typeof TTS_EMOTION_IDS)[number]

export type TtsEmotionOption = {
  id: TtsEmotionId
  label: string
}

export type TtsEmotionsView = {
  pluginId: string
  selectedId: string
  options: TtsEmotionOption[]
}

const EMOTION_SET = new Set<string>(TTS_EMOTION_IDS)
// Lazy: speech units declare at import time, and the speech bridge can reach
// this module (via the assembly bundle) before its body runs. `var` keeps the
// binding readable during cyclic evaluation.
var emotionPluginIds: Set<string> | undefined
function emotionIds(): Set<string> {
  return (emotionPluginIds ??= new Set<string>())
}

/** A speech unit that offers the shared emotion list registers its own id. */
export function declareTtsEmotion(pluginId: string): void {
  const id = pluginId.trim()
  if (!id) throw new Error('tts emotion plugin id missing')
  emotionIds().add(id)
}

export function isTtsEmotionId(raw: string): raw is TtsEmotionId {
  return EMOTION_SET.has(raw)
}

export function parseTtsEmotionId(raw: unknown): TtsEmotionId | undefined {
  const id = String(raw || '').trim()
  return isTtsEmotionId(id) ? id : undefined
}

/** Unknown non-empty id → throw. Empty → undefined (omit field). */
export function requireTtsEmotionId(raw: unknown): TtsEmotionId | undefined {
  const id = String(raw || '').trim()
  if (!id) return undefined
  if (!isTtsEmotionId(id)) {
    throw Object.assign(new Error(t('settings.speech.emotion.unknown')), {
      status: 400,
      code: 'unknown_emotion',
    })
  }
  return id
}

export function ttsEmotionLabel(id: TtsEmotionId): string {
  return t(`settings.speech.emotion.${id}`)
}

export function listTtsEmotionOptions(pluginId: string): TtsEmotionOption[] {
  if (emotionIds().has(pluginId) || getSpeechPack(pluginId)?.emotions) {
    return TTS_EMOTION_IDS.map((id) => ({ id, label: ttsEmotionLabel(id) }))
  }
  return []
}

export function pluginSupportsTtsEmotion(pluginId: string): boolean {
  return listTtsEmotionOptions(pluginId).length > 0
}

export function selectedTtsEmotionId(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  pluginId: string = prefs.speechTtsPluginId,
): string {
  const options = listTtsEmotionOptions(pluginId)
  if (!options.length) return ''
  const stored = prefs.speechTtsEmotionByPlugin?.[pluginId]?.trim() || ''
  if (stored && options.some((o) => o.id === stored)) return stored
  return ''
}

export function buildTtsEmotionsView(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
): TtsEmotionsView {
  const pluginId = prefs.speechTtsPluginId
  const options = listTtsEmotionOptions(pluginId)
  return {
    pluginId,
    selectedId: selectedTtsEmotionId(prefs, pluginId),
    options,
  }
}

export function selectTtsEmotion(emotionId: string): TtsEmotionsView {
  const prefs = loadSpeechOnDevicePrefs()
  const pluginId = prefs.speechTtsPluginId
  const options = listTtsEmotionOptions(pluginId)
  if (!options.length) {
    throw new Error(t('settings.speech.emotion.unsupported'))
  }
  const found = options.find((o) => o.id === emotionId)
  if (!found) {
    throw new Error(t('settings.speech.emotion.unknown'))
  }
  saveSpeechOnDevicePrefs({
    speechTtsEmotionByPlugin: {
      ...(prefs.speechTtsEmotionByPlugin || {}),
      [pluginId]: found.id,
    },
  })
  return buildTtsEmotionsView(loadSpeechOnDevicePrefs())
}

export function emotionArgForTtsInvoke(
  emotion: string | undefined,
  pluginId: string = loadSpeechOnDevicePrefs().speechTtsPluginId,
): string | undefined {
  const explicit = String(emotion || '').trim()
  if (explicit) {
    const parsed = requireTtsEmotionId(explicit)
    if (!pluginSupportsTtsEmotion(pluginId)) {
      throw new Error(t('settings.speech.emotion.unsupported'))
    }
    return parsed
  }
  if (!pluginSupportsTtsEmotion(pluginId)) return undefined
  const stored = selectedTtsEmotionId(loadSpeechOnDevicePrefs(), pluginId)
  return stored || undefined
}

export function assertOnDeviceEmotionAllowed(
  pluginId: string,
  emotion: string | undefined,
): void {
  const raw = String(emotion || '').trim()
  if (!raw) return
  const pack = getSpeechPack(pluginId)
  if (pack && !pack.emotions) {
    throw new Error(t('settings.speech.emotion.unsupported'))
  }
  requireTtsEmotionId(raw)
}

export function cosyVoiceInstructForEmotion(emotion: string | undefined): string {
  const id = parseTtsEmotionId(emotion)
  if (!id || id === 'neutral') return ''
  return t(`settings.speech.emotion.instruct.${id}`)
}
