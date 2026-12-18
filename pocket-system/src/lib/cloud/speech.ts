/**
 * Commercial L2 speech catalog + ASR.
 */

import { assertPointsAvailable } from './pointsSpendGuard.ts'
import { getCloudSessionToken as getCloudSessionTokenFromPrefs } from './prefs.ts'
import {
  CloudApiError,
  isCloudEnabled,
  requireCloud,
} from './commercial-core.ts'
import { ensureOfficialLegalAccepted } from '../legal/reconsent.ts'
import { businessProvider } from './auth.ts'
import { t } from '../i18n/runtime.ts'
import {
  catalogAfterSpeechMeFailure,
  parseSpeechCatalog,
  type SpeechCatalogView,
} from '../speech/voiceComposer.ts'
import {
  encodeOfficialLlmBody,
  officialLlmBodyOverLimit,
} from './llmBody.ts'
import { clearMePayloadMemo, loadMePayload } from './providers/api-client.ts'

export type { SpeechCatalogView }

/** /v1/me already includes speech catalog (configured / tts / asr). */
export async function fetchSpeechCatalog(): Promise<SpeechCatalogView | null> {
  if (!isCloudEnabled() || !getCloudSessionTokenFromPrefs()) {
    clearMePayloadMemo()
    return null
  }
  try {
    const data = await loadMePayload()
    return parseSpeechCatalog(data.speech)
  } catch (err) {
    if (err instanceof CloudApiError) {
      const mapped = catalogAfterSpeechMeFailure(err.status)
      if (mapped) return mapped
    }
    throw err
  }
}

export async function cloudSpeechAsr(body: {
  audioBase64: string
  format?: string
  sampleRate?: number
}): Promise<{ text: string; utterances: unknown[]; asrResourceId?: string }> {
  assertPointsAvailable({ surface: 'chat', official: true })
  await ensureOfficialLegalAccepted('speech')
  requireCloud('speech')
  // CloudBase text-type (application/json) caps at ~100KB; a few seconds of
  // 16 kHz WAV as base64 already exceeds that and is dropped before the
  // function runs (no cloud logs). Same octet-stream wire as official AI.
  const encoded = await encodeOfficialLlmBody({
    audioBase64: body.audioBase64,
    format: body.format || 'wav',
    sampleRate: body.sampleRate || 16_000,
  })
  if (officialLlmBodyOverLimit(encoded)) {
    throw new CloudApiError(
      t('errors.cloud.speechAsrPayloadTooLarge'),
      413,
      'speech_payload_too_large',
    )
  }
  const data = await businessProvider().businessApi<{
    text?: string
    utterances?: unknown[]
    asrResourceId?: string
  }>('speech', '/v1/speech/asr', {
    method: 'POST',
    headers: encoded.headers,
    body: encoded.payload,
  })
  const asrResourceId =
    typeof data.asrResourceId === 'string' ? data.asrResourceId.trim() : ''
  return {
    text: String(data.text || '').trim(),
    utterances: Array.isArray(data.utterances) ? data.utterances : [],
    asrResourceId: asrResourceId || undefined,
  }
}

export async function cloudSpeechTts(body: {
  text: string
  speaker?: string
  emotion?: string
  emotionScale?: number
  style?: string
  speed?: number
  format?: string
}): Promise<{
  audioBase64: string
  mimeType: string
  speaker?: string
  ttsResourceId?: string
}> {
  assertPointsAvailable({ surface: 'chat', official: true })
  await ensureOfficialLegalAccepted('speech')
  requireCloud('speech')
  const text = String(body.text || '').trim()
  if (!text) {
    throw new CloudApiError(t('settings.speech.testTtsNeedText'), 400, 'speech_empty_text')
  }
  const data = await businessProvider().businessApi<{
    audioBase64?: string
    mimeType?: string
    speaker?: string
    ttsResourceId?: string
  }>('speech', '/v1/speech/tts', {
    method: 'POST',
    body: JSON.stringify({
      text,
      speaker: body.speaker,
      emotion: body.emotion,
      emotionScale: body.emotionScale,
      style: body.style,
      speed: body.speed,
      format: body.format,
    }),
  })
  const audioBase64 =
    typeof data.audioBase64 === 'string' ? data.audioBase64 : ''
  if (!audioBase64) {
    throw new CloudApiError(
      t('settings.speech.testTtsNoAudio'),
      502,
      'speech_tts_empty',
    )
  }
  const ttsResourceId =
    typeof data.ttsResourceId === 'string' ? data.ttsResourceId.trim() : ''
  return {
    audioBase64,
    mimeType:
      typeof data.mimeType === 'string' && data.mimeType
        ? data.mimeType
        : 'audio/mpeg',
    speaker: typeof data.speaker === 'string' ? data.speaker : undefined,
    ttsResourceId: ttsResourceId || undefined,
  }
}
