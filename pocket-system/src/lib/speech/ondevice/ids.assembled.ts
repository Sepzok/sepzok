/** Host plugin / pack ids for on-device speech. */

import { SPEECH_PACK_ROWS } from './packs.generated.ts'

export const SPEECH_ASR_CLOUD_ID = 'speech-asr'
export const SPEECH_TTS_CLOUD_ID = 'speech-tts'
export const SPEECH_TTS_SYSTEM_ID = 'speech-tts-system'

export const SPEECH_ASR_ONDEVICE_LIGHT_ID = 'speech-asr-ondevice-light'
export const SPEECH_ASR_ONDEVICE_ZH_ID = 'speech-asr-ondevice-zh'
export const SPEECH_ASR_ONDEVICE_MULTILANG_ID = 'speech-asr-ondevice-multilang'
/** Retired Huayan pack. Kept only so old prefs can migrate to 小雅. */
export const SPEECH_TTS_ONDEVICE_FAST_ID = 'speech-tts-ondevice-fast'
export const SPEECH_TTS_ONDEVICE_XIAOYA_ID = 'speech-tts-ondevice-xiaoya'
export const SPEECH_TTS_ONDEVICE_QUALITY_ID = 'speech-tts-ondevice-quality'
export const SPEECH_TTS_ONDEVICE_EXPRESS_ID = 'speech-tts-ondevice-express'
export const SPEECH_TTS_ONDEVICE_INSTRUCT_ID = 'speech-tts-ondevice-instruct'

export const ONDEVICE_ASR_PLUGIN_IDS = [
  SPEECH_ASR_ONDEVICE_LIGHT_ID,
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_ASR_ONDEVICE_MULTILANG_ID,
] as const

export const ONDEVICE_TTS_PLUGIN_IDS = [
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
  SPEECH_TTS_ONDEVICE_QUALITY_ID,
  SPEECH_TTS_ONDEVICE_EXPRESS_ID,
  SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
] as const

export type OnDeviceAsrPluginId = (typeof ONDEVICE_ASR_PLUGIN_IDS)[number]
export type OnDeviceTtsPluginId = (typeof ONDEVICE_TTS_PLUGIN_IDS)[number]
export type OnDeviceSpeechPluginId = OnDeviceAsrPluginId | OnDeviceTtsPluginId

export function onDeviceAsrPluginIds(): string[] {
  return SPEECH_PACK_ROWS.filter((row) => row.kind === 'asr').map((row) => row.id)
}

export function onDeviceTtsPluginIds(): string[] {
  return SPEECH_PACK_ROWS.filter((row) => row.kind === 'tts').map((row) => row.id)
}

export function isOnDeviceAsrPluginId(id: string): id is OnDeviceAsrPluginId {
  return onDeviceAsrPluginIds().includes(id)
}

export function isOnDeviceTtsPluginId(id: string): id is OnDeviceTtsPluginId {
  return onDeviceTtsPluginIds().includes(id)
}

export function isSystemTtsPluginId(id: string): boolean {
  return id === SPEECH_TTS_SYSTEM_ID
}

export function isOnDeviceSpeechPluginId(
  id: string,
): id is OnDeviceSpeechPluginId {
  return isOnDeviceAsrPluginId(id) || isOnDeviceTtsPluginId(id)
}