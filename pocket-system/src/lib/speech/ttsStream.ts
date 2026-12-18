import type { GatewayTransport } from '../gateway/androidBridge.ts'
import type { InvokeResult } from '../gateway/types.ts'

export const TTS_TEXT_MAX_CHARS = 2000

export type SpeechSynthesisStreamEvent = {
  event: 'delta' | 'done' | 'error'
  audioChunk?: string
  mimeType?: string
  speaker?: string
  status?: number
  error?: string
}

/** Android sync gatewayRpc blocks the WebView JS thread for the whole invoke. */
export function nativeInvokeUsesAsync(transport: GatewayTransport | string): boolean {
  return transport === 'android-bridge'
}

/** Old APKs have no invokeAsync — fall back to sync invoke (may freeze). */
export function nativeInvokeAsyncUnsupported(message: string): boolean {
  return /未知方法[：:].*invokeAsync/i.test(String(message || ''))
}

/** @deprecated use nativeInvokeUsesAsync — every Android invoke is async now. */
export function nativeSpeechSynthesisUsesStream(
  transport: GatewayTransport | string,
  routeName: string,
): boolean {
  return nativeInvokeUsesAsync(transport) && routeName === 'speech_synthesis'
}

export function collectSpeechSynthesisAudio(
  events: SpeechSynthesisStreamEvent[],
): { audioBase64: string; mimeType: string; speaker?: string; status?: number } {
  let audioBase64 = ''
  let mimeType = 'audio/wav'
  let speaker: string | undefined
  let status: number | undefined
  for (const ev of events) {
    if (ev.event === 'error') {
      throw new Error(ev.error || '语音合成失败')
    }
    if (ev.event === 'delta' && typeof ev.audioChunk === 'string') {
      audioBase64 += ev.audioChunk
      continue
    }
    if (ev.event === 'done') {
      if (typeof ev.mimeType === 'string' && ev.mimeType.trim()) mimeType = ev.mimeType
      if (typeof ev.speaker === 'string' && ev.speaker.trim()) speaker = ev.speaker
      if (typeof ev.status === 'number') status = ev.status
    }
  }
  if (!audioBase64) throw new Error('豆包语音合成未返回音频')
  return { audioBase64, mimeType, speaker, status }
}

export function assembleNativeInvokeEnvelope(chunks: string[]): {
  ok: boolean
  status: number
  body: Record<string, unknown>
} {
  const parsed = JSON.parse(chunks.join('') || '{}') as {
    ok?: boolean
    status?: number
    body?: Record<string, unknown>
  }
  if (typeof parsed.ok !== 'boolean' || typeof parsed.status !== 'number') {
    throw new Error('invalid envelope')
  }
  return {
    ok: parsed.ok,
    status: parsed.status,
    body: parsed.body && typeof parsed.body === 'object' ? parsed.body : {},
  }
}

export function speechSynthesisInvokeResult(data: {
  audioBase64: string
  mimeType: string
  speaker?: string
  status?: number
}): InvokeResult {
  return {
    ok: true,
    result: {
      ok: true,
      status: data.status || 200,
      data: {
        audioBase64: data.audioBase64,
        mimeType: data.mimeType,
        speaker: data.speaker,
      },
    },
  }
}
