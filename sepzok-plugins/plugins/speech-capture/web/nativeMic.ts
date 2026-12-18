/**
 * Android installed-app PCM capture via SepzokAndroid.speechRpc.
 * OEM WebViews often fail getUserMedia with NotReadableError after RECORD_AUDIO.
 */
import {
  canOpenHostAppSettings,
  requestHostPermission,
} from '../../../src/lib/hostPermissions.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../../../src/lib/nativeHostBridge.ts'
import {
  normalizeProbeOpts,
  normalizeSubscribeOpts,
  type SpeechProbeResult,
  type SpeechRecordChunk,
  type SpeechSubscribeOpts,
} from '../../../src/lib/speech/speechRecordProbe.ts'

export type NativeWavStop = {
  audioBase64: string
  sampleRate: number
  pcmBytes: number
}

export type NativeWavRecording = {
  stop: () => Promise<NativeWavStop>
  cancel: () => void
  snapshot: () => Promise<NativeWavStop | null>
  level: () => Promise<number>
  probe: (params?: Record<string, unknown>) => Promise<SpeechProbeResult>
  subscribe: (
    params: Record<string, unknown> | undefined,
    onChunk: (chunk: Omit<SpeechRecordChunk, 'source' | 'type' | 'sessionId'>) => void,
  ) => Promise<SpeechSubscribeOpts & { subscribed: true }>
  unsubscribe: () => Promise<{ unsubscribed: boolean }>
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & {
    error?: string
    code?: string
    sessionId?: string
    audioBase64?: string
    sampleRate?: number
    pcmBytes?: number
    rms?: number
  }
}

export const SPEECH_RECORD_CHUNK_EVENT = 'sepzok-speech-record-chunk'

export function canUseNativeMicRecord(): boolean {
  if (!hasNativeHostRpc('speechRpc')) return false
  const android = typeof window !== 'undefined' ? window.SepzokAndroid : null
  if (!android || typeof android.pluginCall !== 'function') return true
  const raw = invokeNativeHostRpc('speechRpc', 'available', '{}')
  if (!raw) return false
  try {
    const parsed = JSON.parse(raw) as { ok?: boolean; body?: { available?: boolean } }
    return parsed.ok === true && parsed.body?.available === true
  } catch {
    return false
  }
}

type SpeechRpcStartBridge = {
  speechRpcStart?: (
    hostToken: string | null,
    method: string | null,
    bodyJson: string | null,
    callId: string,
  ) => void
}

const pendingSpeechRpc = new Map<
  string,
  { resolve: (raw: string) => void; timer: ReturnType<typeof setTimeout> }
>()
let speechRpcSeq = 0
let speechRpcDoneHookInstalled = false

function installSpeechRpcDoneHook(): void {
  if (speechRpcDoneHookInstalled || typeof window === 'undefined') return
  speechRpcDoneHookInstalled = true
  ;(window as Window & { __sepzokSpeechRpcDone?: (id: string, raw: string) => void })
    .__sepzokSpeechRpcDone = (callId, raw) => {
    const hit = pendingSpeechRpc.get(callId)
    if (!hit) return
    pendingSpeechRpc.delete(callId)
    clearTimeout(hit.timer)
    hit.resolve(raw)
  }
}

function speechRpcStartBridge(): SpeechRpcStartBridge | null {
  if (typeof window === 'undefined') return null
  const ios = window.SepzokIos
  if (ios && typeof ios.speechRpcStart === 'function') return ios
  const mac = window.SepzokMac
  if (mac && typeof mac.speechRpcStart === 'function') return mac
  return null
}

function parseSpeechEnvelope(raw: string | null): RpcEnvelope {
  if (raw == null) {
    return { ok: false, status: 500, body: { error: 'speechRpc unavailable' } }
  }
  try {
    const parsed = JSON.parse(raw) as RpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return { ok: false, status: 500, body: { error: 'invalid envelope' } }
    }
    if (!parsed.body || typeof parsed.body !== 'object') {
      parsed.body = {}
    }
    return parsed
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed' } }
  }
}

function callSpeechRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  try {
    const raw = invokeNativeHostRpc('speechRpc', method, JSON.stringify(body))
    return parseSpeechEnvelope(raw)
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed' } }
  }
}

/** Prefer async bridge on iOS/Mac so mic open is not under sync WebKit XHR. */
async function callSpeechRpcAsync(
  method: string,
  body: Record<string, unknown> = {},
): Promise<RpcEnvelope> {
  const bridge = speechRpcStartBridge()
  const token =
    typeof window !== 'undefined'
      ? window.__sepzokHostBridgeToken?.trim() || ''
      : ''
  if (!bridge?.speechRpcStart || !token) {
    return callSpeechRpc(method, body)
  }
  installSpeechRpcDoneHook()
  speechRpcSeq += 1
  const callId = `s${Date.now().toString(36)}-${speechRpcSeq}`
  try {
    const raw = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingSpeechRpc.delete(callId)
        reject(new Error('speechRpc timeout'))
      }, 45_000)
      pendingSpeechRpc.set(callId, { resolve, timer })
      try {
        bridge.speechRpcStart!(token, method, JSON.stringify(body), callId)
      } catch (e) {
        pendingSpeechRpc.delete(callId)
        clearTimeout(timer)
        reject(e instanceof Error ? e : new Error('speechRpc start failed'))
      }
    })
    return parseSpeechEnvelope(raw)
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed' } }
  }
}

export class NativeMicError extends Error {
  readonly code: 'mic_permission' | 'mic_busy' | 'other'
  readonly canOpenSettings: boolean

  constructor(
    message: string,
    code: 'mic_permission' | 'mic_busy' | 'other',
    canOpenSettings: boolean,
  ) {
    super(message)
    this.name = code === 'mic_busy' ? 'NotReadableError' : 'NativeMicError'
    this.code = code
    this.canOpenSettings = canOpenSettings
  }
}

function throwFromEnvelope(env: RpcEnvelope): never {
  const code = typeof env.body.code === 'string' ? env.body.code : ''
  const message =
    typeof env.body.error === 'string' && env.body.error
      ? env.body.error
      : '无法打开麦克风'
  const settings = canOpenHostAppSettings()
  if (code === 'mic_permission') {
    throw new NativeMicError(message, 'mic_permission', settings)
  }
  if (code === 'mic_busy') {
    throw new NativeMicError(message, 'mic_busy', settings)
  }
  throw new NativeMicError(message, 'other', settings)
}

export async function startNativeWavRecording(): Promise<NativeWavRecording> {
  const perm = await requestHostPermission('microphone')
  if (perm === 'denied') {
    throw new NativeMicError(
      '需允许使用麦克风',
      'mic_permission',
      canOpenHostAppSettings(),
    )
  }
  const started = await callSpeechRpcAsync('start')
  if (!started.ok) throwFromEnvelope(started)
  const sessionId =
    typeof started.body.sessionId === 'string' ? started.body.sessionId : ''
  if (!sessionId) {
    throw new NativeMicError('无法打开麦克风', 'mic_busy', canOpenHostAppSettings())
  }
  let finished = false
  let chunkHandler:
    | ((chunk: Omit<SpeechRecordChunk, 'source' | 'type' | 'sessionId'>) => void)
    | null = null

  const onNativeChunk = (ev: Event) => {
    const detail = (ev as CustomEvent<Record<string, unknown>>).detail
    if (!detail || typeof detail !== 'object') return
    if (String(detail.sessionId || '') !== sessionId) return
    if (!chunkHandler) return
    chunkHandler({
      sampleRate:
        typeof detail.sampleRate === 'number' && detail.sampleRate > 0
          ? detail.sampleRate
          : 16_000,
      hopMs: typeof detail.hopMs === 'number' ? detail.hopMs : 40,
      format:
        detail.format === 'f32' ? 'f32' : 'pcm_s16le_b64',
      seq: typeof detail.seq === 'number' ? detail.seq : 0,
      dropped: typeof detail.dropped === 'number' ? detail.dropped : 0,
      pcmBase64:
        typeof detail.pcmBase64 === 'string' ? detail.pcmBase64 : undefined,
      samples: Array.isArray(detail.samples)
        ? (detail.samples as number[])
        : undefined,
    })
  }

  if (typeof window !== 'undefined') {
    window.addEventListener(SPEECH_RECORD_CHUNK_EVENT, onNativeChunk as EventListener)
  }

  const detach = () => {
    chunkHandler = null
    if (typeof window !== 'undefined') {
      window.removeEventListener(
        SPEECH_RECORD_CHUNK_EVENT,
        onNativeChunk as EventListener,
      )
    }
  }

  return {
    stop: async () => {
      if (finished) throw new Error('录音已结束')
      finished = true
      detach()
      const stopped = await callSpeechRpcAsync('stop', { sessionId })
      if (!stopped.ok) throwFromEnvelope(stopped)
      const b64 =
        typeof stopped.body.audioBase64 === 'string' ? stopped.body.audioBase64 : ''
      if (!b64) throw new Error('没有录到声音')
      const sampleRate =
        typeof stopped.body.sampleRate === 'number' && stopped.body.sampleRate > 0
          ? stopped.body.sampleRate
          : 16_000
      const pcmBytes =
        typeof stopped.body.pcmBytes === 'number' && stopped.body.pcmBytes >= 0
          ? stopped.body.pcmBytes
          : 0
      return { audioBase64: b64, sampleRate, pcmBytes }
    },
    cancel: () => {
      if (finished) return
      finished = true
      detach()
      void callSpeechRpcAsync('cancel', { sessionId })
    },
    snapshot: async () => {
      if (finished) return null
      const snapped = await callSpeechRpcAsync('snapshot', { sessionId })
      if (!snapped.ok) {
        const code = typeof snapped.body.code === 'string' ? snapped.body.code : ''
        const message =
          typeof snapped.body.error === 'string' ? snapped.body.error : ''
        if (code === 'unknown_method' || /未知语音采集方法/.test(message)) {
          return null
        }
        throwFromEnvelope(snapped)
      }
      const b64 =
        typeof snapped.body.audioBase64 === 'string' ? snapped.body.audioBase64 : ''
      if (!b64) return null
      const sampleRate =
        typeof snapped.body.sampleRate === 'number' && snapped.body.sampleRate > 0
          ? snapped.body.sampleRate
          : 16_000
      const pcmBytes =
        typeof snapped.body.pcmBytes === 'number' && snapped.body.pcmBytes >= 0
          ? snapped.body.pcmBytes
          : 0
      return { audioBase64: b64, sampleRate, pcmBytes }
    },
    level: async () => {
      if (finished) return 0
      const env = await callSpeechRpcAsync('level', { sessionId })
      if (!env.ok) return 0
      const rms = Number(env.body.rms)
      return Number.isFinite(rms) && rms > 0 ? rms : 0
    },
    probe: async (params) => {
      if (finished) throw new Error('没有进行中的录音')
      const opts = normalizeProbeOpts(params)
      const env = await callSpeechRpcAsync('probe', {
        sessionId,
        detail: opts.detail,
        length: opts.length,
        barCount: opts.barCount,
      })
      if (!env.ok) throwFromEnvelope(env)
      const sampleRate =
        typeof env.body.sampleRate === 'number' && env.body.sampleRate > 0
          ? env.body.sampleRate
          : 16_000
      if (opts.detail === 'rms') {
        const rms = Number(env.body.rms)
        return {
          sampleRate,
          detail: 'rms',
          rms: Number.isFinite(rms) && rms > 0 ? rms : 0,
        }
      }
      if (opts.detail === 'bars') {
        const bars = Array.isArray(env.body.bars)
          ? (env.body.bars as number[]).map((v) => {
              const n = Number(v)
              return Number.isFinite(n) && n > 0 ? Math.min(1, n) : 0
            })
          : []
        return {
          sampleRate,
          detail: 'bars',
          bars,
          barCount:
            typeof env.body.barCount === 'number' ? env.body.barCount : bars.length,
        }
      }
      const samples = Array.isArray(env.body.samples)
        ? (env.body.samples as number[]).map((v) => {
            const n = Number(v)
            return Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0
          })
        : []
      return {
        sampleRate,
        detail: 'samples',
        samples,
        length:
          typeof env.body.length === 'number' ? env.body.length : samples.length,
      }
    },
    subscribe: async (params, onChunk) => {
      if (finished) throw new Error('没有进行中的录音')
      if (chunkHandler) throw new Error('录音流已有订阅，请先退订')
      const opts = normalizeSubscribeOpts(params)
      const env = await callSpeechRpcAsync('subscribe', {
        sessionId,
        hopMs: opts.hopMs,
        format: opts.format,
      })
      if (!env.ok) throwFromEnvelope(env)
      chunkHandler = onChunk
      const hopMs =
        typeof env.body.hopMs === 'number' ? env.body.hopMs : opts.hopMs
      const format =
        env.body.format === 'f32' ? 'f32' : opts.format
      return {
        subscribed: true as const,
        hopMs,
        format: format as SpeechSubscribeOpts['format'],
      }
    },
    unsubscribe: async () => {
      const had = !!chunkHandler
      chunkHandler = null
      if (finished) return { unsubscribed: had }
      await callSpeechRpcAsync('unsubscribe', { sessionId })
      return { unsubscribed: had }
    },
  }
}
