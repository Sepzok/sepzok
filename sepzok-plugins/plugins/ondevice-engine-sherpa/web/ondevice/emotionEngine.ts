/**
 * CosyVoice emotion-read runtime. Same hosted zip as the instruct TTS pack
 * (models + arm64 libs). Settings treat it as an engine, not a voice pack.
 */
import {
  emotionRuntimePack,
  isEmotionRuntimePack,
  resolveSpeechPackSourceUrls,
} from './packs.ts'

export const EMOTION_ENGINE_PACK_ID = 'speech-emotion-engine-ondevice'

const instruct = emotionRuntimePack()
const archive = instruct?.modelScopeFile?.trim() ?? ''
if (instruct && !archive) throw new Error('speech emotion runtime is not unique')

export const EMOTION_ENGINE_ARCHIVE = archive
export const EMOTION_ENGINE_BYTES = instruct?.bytes ?? 0
export const EMOTION_ENGINE_SHA256 = instruct?.sha256 ?? ''
export const EMOTION_ENGINE_MIN_AVAIL_MB = instruct?.minAvailMb ?? 0

const emotionSources = instruct
  ? resolveSpeechPackSourceUrls(instruct)
  : { pocket: '', original: '' }

export const EMOTION_ENGINE_URL = emotionSources.pocket || emotionSources.original
export const EMOTION_ENGINE_SOURCE_URLS = emotionSources

export function isEmotionEnginePackId(packId: string | undefined): boolean {
  return packId === EMOTION_ENGINE_PACK_ID || isEmotionRuntimePack(packId)
}

export function formatEmotionEngineMb(bytes = EMOTION_ENGINE_BYTES): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}
