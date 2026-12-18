import { invokeGatewayCapability } from '../../../src/lib/gateway/client.ts'
import { HOST_SETTINGS_PRINCIPAL } from '../../../src/lib/gateway/principal.ts'
import type { InvokeResult } from '../../../src/lib/gateway/types.ts'

export const SEPZOK_SPEECH_CONNECTION = 'sepzok-speech'

/** Same flat arg shape as pocket.speech.speak / recognize in speechBridge. */
export type SpeechSynthesisInvokeArgs = {
  text: string
  speaker?: string
  emotion?: string
  emotionScale?: number
  style?: string
  speed?: number
  format?: string
  packId?: string
  /** Android on-device: play via AudioTrack and skip shipping audio into JS. */
  play?: boolean
  /** Light-app cache partition; host settings TTS uses `__host__`. */
  appId?: string
  /** Pin known phrases so LRU does not evict them. */
  pin?: boolean
}

export type SpeechSynthesisResult = {
  audioBase64: string
  mimeType: string
  speaker?: string
  played?: boolean
  /** Playback already finished in the slot backend (system speechSynthesis). */
  spoken?: boolean
  ttsResourceId?: string
}

export type SpeechRecognizeInvokeArgs = {
  audioBase64: string
  format?: string
  sampleRate?: number
  packId?: string
  /** Host-plugin probe clips skip the talk-presence gate. */
  skipPresence?: boolean
}

function isSpeechPayload(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const rec = value as Record<string, unknown>
  return (
    typeof rec.text === 'string' ||
    typeof rec.audioBase64 === 'string' ||
    Array.isArray(rec.utterances)
  )
}

/** Walk invoke / HTTP envelopes until text or audio is found. */
export function unwrapSpeechInvokePayload(result: unknown): Record<string, unknown> {
  const seen = new Set<unknown>()
  const walk = (value: unknown): Record<string, unknown> | null => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || seen.has(value)) {
      return null
    }
    seen.add(value)
    if (isSpeechPayload(value)) return value as Record<string, unknown>
    const rec = value as Record<string, unknown>
    return (
      walk(rec.result) ||
      walk(rec.data) ||
      walk(rec.body) ||
      null
    )
  }
  return walk(result) ?? {}
}

function speechPayloadFromInvoke(result: InvokeResult): Record<string, unknown> {
  return unwrapSpeechInvokePayload(result.result ?? result)
}

export async function invokeGatewaySpeechSynthesis(
  args: SpeechSynthesisInvokeArgs,
): Promise<SpeechSynthesisResult> {
  const result = await invokeGatewayCapability(
    HOST_SETTINGS_PRINCIPAL,
    SEPZOK_SPEECH_CONNECTION,
    'speech_synthesis',
    {
      text: args.text,
      speaker: args.speaker,
      emotion: args.emotion,
      emotionScale: args.emotionScale,
      style: args.style,
      speed: args.speed,
      format: args.format,
      packId: args.packId || undefined,
    },
  )
  const data = speechPayloadFromInvoke(result)
  const audioBase64 = String(data.audioBase64 || '')
  if (!audioBase64) throw new Error('豆包语音合成未返回音频')
  return {
    audioBase64,
    mimeType: String(data.mimeType || 'audio/mpeg'),
    speaker: data.speaker != null ? String(data.speaker) : undefined,
  }
}

export async function invokeGatewaySpeechRecognize(
  args: SpeechRecognizeInvokeArgs,
): Promise<{ text: string; utterances?: unknown[] }> {
  const result = await invokeGatewayCapability(
    HOST_SETTINGS_PRINCIPAL,
    SEPZOK_SPEECH_CONNECTION,
    'speech_recognize',
    {
      audioBase64: args.audioBase64,
      format: args.format,
      sampleRate: args.sampleRate,
      packId: args.packId || undefined,
    },
  )
  const data = speechPayloadFromInvoke(result)
  return {
    text: String(data.text || ''),
    utterances: Array.isArray(data.utterances) ? data.utterances : [],
  }
}

export async function invokeHostSpeechSynthesis(
  args: SpeechSynthesisInvokeArgs,
  opts: { preferredProviderId?: string } = {},
): Promise<SpeechSynthesisResult> {
  const { invokeHostSlot, resolveWiredSpeechTtsBackendId } = await import(
    '../../../src/lib/capability/slotRouter.ts'
  )
  const { HOST_SLOTS } = await import('../../../src/lib/capability/slots.ts')
  return invokeHostSlot(HOST_SLOTS.speechTts, 'speak', args, {
    preferredProviderId:
      opts.preferredProviderId || resolveWiredSpeechTtsBackendId(),
  })
}

export async function invokeHostSpeechRecognize(
  args: SpeechRecognizeInvokeArgs,
  opts: { preferredProviderId?: string } = {},
): Promise<{ text: string; utterances?: unknown[]; asrResourceId?: string }> {
  const { invokeHostSlot, resolveWiredSpeechAsrBackendId } = await import(
    '../../../src/lib/capability/slotRouter.ts'
  )
  const { HOST_SLOTS } = await import('../../../src/lib/capability/slots.ts')
  return invokeHostSlot(HOST_SLOTS.speechAsr, 'recognize', args, {
    preferredProviderId:
      opts.preferredProviderId || resolveWiredSpeechAsrBackendId(),
  })
}
