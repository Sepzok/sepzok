import {
  canOpenHostAppSettings,
  canUseHostPermissions,
  requestHostPermission,
} from '../../../src/lib/hostPermissions.ts'
// Leaf module. The hostCapabilityMesh barrel is still initializing when this file loads.
import { registerLocalHostSlotProbe } from '../../../src/lib/meshBridge.ts'
import {
  NativeMicError,
  canUseNativeMicRecord,
  startNativeWavRecording,
} from './nativeMic.ts'
import { base64ToBytes, bytesToBase64 } from '../../../src/lib/speech/audioCodec.ts'
import { consumeSkipNextMicOpenSfx, playMicOpenSfx } from '../../../src/lib/speech/micOpenSfx.ts'
import { denoisePcmFloat, rms } from '../../../src/lib/speech/pcmDenoise.ts'
import {
  buildProbeFromFloat,
  floatToS16leBytes,
  normalizeProbeOpts,
  normalizeSubscribeOpts,
  samplesPerHop,
  type SpeechProbeResult,
  type SpeechRecordChunk,
  type SpeechStreamFormat,
  type SpeechSubscribeOpts,
} from '../../../src/lib/speech/speechRecordProbe.ts'
import { encodeWavPcmS16le, floatToS16 } from '../../../src/lib/speech/wavPcm.ts'

export { bytesToBase64, encodeWavPcmS16le, floatToS16 }

export class MicPermissionError extends Error {
  readonly code = 'mic_permission'
  readonly canOpenSettings: boolean

  constructor(message: string, canOpenSettings: boolean) {
    super(message)
    this.name = 'MicPermissionError'
    this.canOpenSettings = canOpenSettings
  }
}

export function isMicPermissionError(err: unknown): err is MicPermissionError {
  return err instanceof MicPermissionError
}

export function isMicPermissionDenied(err: unknown): boolean {
  if (isMicPermissionError(err)) return true
  if (err instanceof NativeMicError && err.code === 'mic_permission') return true
  const name = err instanceof Error ? err.name : ''
  return name === 'NotAllowedError' || name === 'PermissionDeniedError'
}

/** Chrome / WebView: getUserMedia failed to open the capture device. */
export function isMicSourceBusy(err: unknown): boolean {
  if (err instanceof NativeMicError && err.code === 'mic_busy') return true
  const name = err instanceof Error ? err.name : ''
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return name === 'NotReadableError' || /could not start audio source/i.test(msg)
}

export const WAV_TARGET_RATE = 16_000
export const WAV_MAX_SECONDS = 30

export type EncodedWav = {
  bytes: Uint8Array
  audioBase64: string
  format: 'wav'
  sampleRate: number
  pcmBytes: number
}

export type WavRecording = {
  stop: () => Promise<EncodedWav>
  cancel: () => void
  /** Current clip without ending capture. Empty / too-short → null. */
  snapshot: () => Promise<EncodedWav | null>
  /** Recent-window RMS 0–1 for the live meter. */
  level: () => Promise<number>
  /** Live data grades: rms / bars / samples (host data only). */
  probe: (params?: Record<string, unknown>) => Promise<SpeechProbeResult>
  /** Push PCM chunks; one subscriber per session. */
  subscribe: (
    params: Record<string, unknown> | undefined,
    onChunk: (chunk: Omit<SpeechRecordChunk, 'source' | 'type' | 'sessionId'>) => void,
  ) => Promise<SpeechSubscribeOpts & { subscribed: true }>
  unsubscribe: () => Promise<{ unsubscribed: boolean }>
}

function flattenRecentFloat(
  chunks: Float32Array[],
  maxSamples: number,
): Float32Array {
  let total = 0
  for (const c of chunks) total += c.length
  const take = Math.min(total, maxSamples)
  const out = new Float32Array(take)
  let need = take
  for (let i = chunks.length - 1; i >= 0 && need > 0; i--) {
    const c = chunks[i]!
    const n = Math.min(c.length, need)
    out.set(c.subarray(c.length - n), need - n)
    need -= n
  }
  return out
}

export function downsampleToRate(
  input: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (!input.length || fromRate <= 0 || toRate <= 0) return new Float32Array(0)
  if (fromRate === toRate) return input
  const ratio = fromRate / toRate
  const outLen = Math.max(1, Math.round(input.length / ratio))
  const out = new Float32Array(outLen)
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0
    let n = 0
    for (let j = start; j < end; j++) {
      sum += input[j] ?? 0
      n++
    }
    out[i] = n ? sum / n : (input[start] ?? 0)
  }
  return out
}

function encodeRecordedPcmBytes(
  floatChunks: Float32Array[],
  fromRate: number,
  toRate: number,
): Omit<EncodedWav, 'audioBase64'> {
  let total = 0
  for (const c of floatChunks) total += c.length
  const merged = new Float32Array(total)
  let offset = 0
  for (const c of floatChunks) {
    merged.set(c, offset)
    offset += c.length
  }
  const down = downsampleToRate(merged, fromRate, toRate)
  const pcm = floatToS16(denoisePcmFloat(down, toRate)) // 100 Hz HP + pause gate
  const bytes = encodeWavPcmS16le(pcm, toRate)
  return {
    bytes,
    format: 'wav',
    sampleRate: toRate,
    pcmBytes: pcm.byteLength,
  }
}

export function encodeRecordedPcm(
  floatChunks: Float32Array[],
  fromRate: number,
  toRate = WAV_TARGET_RATE,
): EncodedWav {
  const encoded = encodeRecordedPcmBytes(floatChunks, fromRate, toRate)
  return {
    ...encoded,
    audioBase64: bytesToBase64(encoded.bytes),
  }
}

export async function encodeRecordedPcmOffMain(
  floatChunks: Float32Array[],
  fromRate: number,
  toRate = WAV_TARGET_RATE,
): Promise<EncodedWav> {
  const encoded = encodeRecordedPcmBytes(floatChunks, fromRate, toRate)
  const { encodeAudioBase64 } = await import('../../../src/lib/speech/audioCodecHost.ts')
  return {
    ...encoded,
    audioBase64: await encodeAudioBase64(encoded.bytes),
  }
}

function throwMicDenied(): never {
  throw new MicPermissionError('需允许使用麦克风', canOpenHostAppSettings())
}

async function ensureMicStream(): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('当前环境无法使用麦克风')
  }
  if (canUseHostPermissions()) {
    const perm = await requestHostPermission('microphone')
    // Permanently denied: system dialog will not appear again.
    if (perm === 'denied') throwMicDenied()
    // Do not treat host `prompt` as fatal — OEM status can lag behind a
    // grant already made in Settings. getUserMedia is the capture truth.
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: { ideal: 1 },
        echoCancellation: true,
        noiseSuppression: true,
      },
    })
  } catch (err) {
    if (isMicPermissionDenied(err)) throwMicDenied()
    // Some WebViews reject echoCancellation / channelCount. Do not retry
    // permission denial — only relax optional capture constraints.
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (retryErr) {
      if (isMicPermissionDenied(retryErr)) throwMicDenied()
      throw retryErr
    }
  }
}

function decodeNativeWav(audioBase64: string, sampleRate: number, pcmBytes: number): EncodedWav {
  const estimated =
    pcmBytes > 0 ? pcmBytes : Math.max(0, Math.floor(audioBase64.length * 0.75) - 44)
  return {
    bytes: new Uint8Array(0),
    audioBase64,
    format: 'wav',
    sampleRate,
    pcmBytes: estimated,
  }
}

/**
 * Hold-to-talk capture → 16 kHz mono PCM WAV.
 * Installed Android app uses native AudioRecord (WebView getUserMedia is
 * unreliable on several OEMs). Browser / iOS still use getUserMedia.
 * Do not use MediaRecorder (often webm) and label it wav.
 */
export async function startWavRecording(): Promise<WavRecording> {
  const rec = await openWavRecording()
  if (!consumeSkipNextMicOpenSfx()) playMicOpenSfx()
  return rec
}

/** PCM slices pulled while the gesture is held, in order, become one WAV. */
export function wavFromPeerPcmChunks(
  parts: readonly string[],
  sampleRate: number,
): EncodedWav {
  const buffers = parts.filter(Boolean).map((part) => base64ToBytes(part))
  const total = buffers.reduce((sum, buf) => sum + buf.byteLength, 0)
  const pcm = new Uint8Array(total)
  let offset = 0
  for (const buf of buffers) {
    pcm.set(buf, offset)
    offset += buf.byteLength
  }
  const samples = Math.floor(pcm.byteLength / 2)
  const view = new DataView(pcm.buffer, pcm.byteOffset, samples * 2)
  const ints = new Int16Array(samples)
  for (let i = 0; i < samples; i++) ints[i] = view.getInt16(i * 2, true)
  const wav = encodeWavPcmS16le(ints, sampleRate)
  return decodeNativeWav(bytesToBase64(wav), sampleRate, samples * 2)
}

async function tryMinePeerMicRecording(): Promise<WavRecording | null> {
  const { openMinePeerSensorSession } = await import(
    '../../../src/lib/meshBridge.ts'
  )
  let session: Awaited<ReturnType<typeof openMinePeerSensorSession>> = null
  try {
    session = await openMinePeerSensorSession(
      'speech.mic',
      () => canUseNativeMicRecord(),
    )
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: string }).code || '')
        : ''
    if (code === 'sensor_denied' || code === 'permission_denied') {
      throw new MicPermissionError(
        err instanceof Error ? err.message : '对面没有允许使用麦克风',
        false,
      )
    }
    return null
  }
  if (!session) return null
  const live = session
  let closed = false
  let sinceByte = 0
  let seq = 0
  let sampleRate = WAV_TARGET_RATE
  let hopMs = 200
  const pieces: string[] = []
  const listeners = new Set<
    (chunk: Omit<SpeechRecordChunk, 'source' | 'type' | 'sessionId'>) => void
  >()
  let chain: Promise<void> = Promise.resolve()
  let pump: ReturnType<typeof setInterval> | null = null
  const stopPump = () => {
    if (pump != null) {
      clearInterval(pump)
      pump = null
    }
  }
  const pull = () => {
    const run = chain.then(async () => {
      if (closed) return
      const { readHostNodeSurface } = await import('../../../src/lib/hostNodeSurfaces.ts')
      const consumePeerMicSnapshot = readHostNodeSurface('consumePeerMicSnapshot')
      if (!consumePeerMicSnapshot) {
        throw new Error('peer mic unavailable')
      }
      const { callHostCapability } = await import('../../../src/lib/meshBridge.ts')
      const next = await consumePeerMicSnapshot({
        sessionId: live.sessionId,
        sinceByte,
        rpc: async (body) => {
          const env = await callHostCapability({
            id: 'speech.mic',
            method: 'snapshot',
            target: live.peerOrigin,
            body,
          })
          return { ok: env.ok, body: env.body }
        },
        onChunk: (pcmBase64, rate) => {
          if (!pcmBase64) return
          pieces.push(pcmBase64)
          sampleRate = rate
          seq += 1
          const chunk = {
            sampleRate: rate,
            hopMs,
            format: 'pcm_s16le_b64' as const,
            seq,
            dropped: 0,
            pcmBase64,
          }
          for (const fn of listeners) fn(chunk)
        },
      })
      sinceByte = next.sinceByte
    })
    chain = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }
  const close = () => {
    if (closed) return
    closed = true
    stopPump()
    live.close()
  }
  pump = setInterval(() => {
    void pull()
  }, 200)
  void pull()
  return {
    stop: async () => {
      stopPump()
      let pullError: unknown
      try {
        await pull()
      } catch (err) {
        pullError = err
      }
      const held = pieces.slice()
      const rate = sampleRate
      close()
      if (pullError && held.length === 0) throw pullError
      if (!held.length) throw new Error('对面没有返回录音')
      return wavFromPeerPcmChunks(held, rate)
    },
    cancel: () => close(),
    snapshot: async () => {
      if (closed) return null
      await pull()
      if (!pieces.length) return null
      return wavFromPeerPcmChunks(pieces, sampleRate)
    },
    level: async () => 0,
    probe: async (): Promise<SpeechProbeResult> => ({
      sampleRate: WAV_TARGET_RATE,
      detail: 'rms',
      rms: 0,
    }),
    subscribe: async (params, onChunk) => {
      const opts = normalizeSubscribeOpts(
        params as Record<string, unknown> | null | undefined,
      )
      hopMs = opts.hopMs
      listeners.add(onChunk)
      return { subscribed: true as const, hopMs: opts.hopMs, format: opts.format }
    },
    unsubscribe: async () => {
      const had = listeners.size > 0
      listeners.clear()
      return { unsubscribed: had }
    },
  }
}

async function openWavRecording(): Promise<WavRecording> {
  if (canUseNativeMicRecord()) {
    try {
      const rec = await startNativeWavRecording()
      return {
        stop: async () => {
          const wav = await rec.stop()
          return decodeNativeWav(wav.audioBase64, wav.sampleRate, wav.pcmBytes)
        },
        cancel: () => rec.cancel(),
        snapshot: async () => {
          const wav = await rec.snapshot()
          if (!wav?.audioBase64) return null
          return decodeNativeWav(wav.audioBase64, wav.sampleRate, wav.pcmBytes)
        },
        level: () => rec.level(),
        probe: (params) => rec.probe(params),
        subscribe: (params, onChunk) => rec.subscribe(params, onChunk),
        unsubscribe: () => rec.unsubscribe(),
      }
    } catch (err) {
      if (err instanceof NativeMicError && err.code === 'mic_permission') {
        throw new MicPermissionError(err.message, err.canOpenSettings)
      }
      throw err
    }
  }
  const peerRec = await tryMinePeerMicRecording()
  if (peerRec) return peerRec
  const stream = await ensureMicStream()
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop())
    throw new Error('当前环境无法录音')
  }
  const ctx = new AudioCtx()
  if (ctx.state === 'suspended') await ctx.resume()
  const source = ctx.createMediaStreamSource(stream)
  const mute = ctx.createGain()
  mute.gain.value = 0
  const chunks: Float32Array[] = []
  let liveRms = 0
  let node: AudioWorkletNode | ScriptProcessorNode | null = null
  let stopped = false
  let streamSub: {
    hopMs: number
    format: SpeechStreamFormat
    onChunk: (chunk: Omit<SpeechRecordChunk, 'source' | 'type' | 'sessionId'>) => void
    seq: number
    dropped: number
    pending: number[]
  } | null = null

  const ingestFloat = (data: Float32Array) => {
    chunks.push(data)
    liveRms = rms(data)
    // Cap retained capture for probe (~4s @ 48k) so heap stays bounded.
    let total = 0
    for (const c of chunks) total += c.length
    const maxKeep = Math.round((ctx.sampleRate || 48_000) * 4)
    while (total > maxKeep && chunks.length > 1) {
      const dropped = chunks.shift()
      total -= dropped?.length ?? 0
    }
    const sub = streamSub
    if (!sub || stopped) return
    for (let i = 0; i < data.length; i++) sub.pending.push(data[i] ?? 0)
    const need = samplesPerHop(ctx.sampleRate || 48_000, sub.hopMs)
    while (sub.pending.length >= need) {
      const slice = sub.pending.splice(0, need)
      sub.seq += 1
      // Backpressure: if more hops are already buffered, drop this one and keep latest.
      if (sub.pending.length >= need) {
        sub.dropped += 1
        continue
      }
      const payload: Omit<SpeechRecordChunk, 'source' | 'type' | 'sessionId'> = {
        sampleRate: ctx.sampleRate || 48_000,
        hopMs: sub.hopMs,
        format: sub.format,
        seq: sub.seq,
        dropped: sub.dropped,
      }
      if (sub.format === 'f32') {
        payload.samples = slice
      } else {
        payload.pcmBase64 = bytesToBase64(floatToS16leBytes(slice))
      }
      sub.onChunk(payload)
    }
  }

  const cleanup = () => {
    if (stopped) return
    stopped = true
    streamSub = null
    try {
      node?.disconnect()
    } catch {
      /* ignore */
    }
    try {
      mute.disconnect()
    } catch {
      /* ignore */
    }
    try {
      source.disconnect()
    } catch {
      /* ignore */
    }
    stream.getTracks().forEach((t) => t.stop())
    void ctx.close()
  }

  const workletSrc = `
    class PocketPcmCapture extends AudioWorkletProcessor {
      process(inputs) {
        const ch = inputs[0] && inputs[0][0]
        if (ch && ch.length) this.port.postMessage(ch.slice(0))
        return true
      }
    }
    registerProcessor('pocket-pcm-capture', PocketPcmCapture)
  `

  try {
    const blob = new Blob([workletSrc], { type: 'application/javascript' })
    const url = URL.createObjectURL(blob)
    await ctx.audioWorklet.addModule(url)
    URL.revokeObjectURL(url)
    if (ctx.state === 'suspended') await ctx.resume()
    const worklet = new AudioWorkletNode(ctx, 'pocket-pcm-capture')
    worklet.port.onmessage = (ev) => {
      if (ev.data instanceof Float32Array) ingestFloat(ev.data)
    }
    source.connect(worklet)
    worklet.connect(mute)
    mute.connect(ctx.destination)
    node = worklet
  } catch {
    if (ctx.state === 'suspended') await ctx.resume()
    const proc = ctx.createScriptProcessor(4096, 1, 1)
    proc.onaudioprocess = (ev) => {
      const ch = ev.inputBuffer.getChannelData(0)
      ingestFloat(new Float32Array(ch))
    }
    source.connect(proc)
    proc.connect(mute)
    mute.connect(ctx.destination)
    node = proc
  }

  const sampleRateOf = () => ctx.sampleRate || 48_000

  return {
    stop: async () => {
      const rate = sampleRateOf()
      cleanup()
      if (!chunks.length) {
        throw new Error('没有录到声音')
      }
      return encodeRecordedPcmOffMain(chunks, rate, WAV_TARGET_RATE)
    },
    cancel: () => {
      cleanup()
    },
    snapshot: async () => {
      if (stopped || !chunks.length) return null
      const rate = sampleRateOf()
      return encodeRecordedPcmOffMain(chunks.slice(), rate, WAV_TARGET_RATE)
    },
    level: async () => (stopped ? 0 : liveRms),
    probe: async (params) => {
      if (stopped) throw new Error('没有进行中的录音')
      const opts = normalizeProbeOpts(params)
      const rate = sampleRateOf()
      const recent = flattenRecentFloat(
        chunks,
        Math.max(opts.length * 4, Math.round(rate * 0.5)),
      )
      return buildProbeFromFloat(recent, rate, opts)
    },
    subscribe: async (params, onChunk) => {
      if (stopped) throw new Error('没有进行中的录音')
      if (streamSub) throw new Error('录音流已有订阅，请先退订')
      const opts = normalizeSubscribeOpts(params)
      streamSub = {
        hopMs: opts.hopMs,
        format: opts.format,
        onChunk,
        seq: 0,
        dropped: 0,
        pending: [],
      }
      return { subscribed: true as const, hopMs: opts.hopMs, format: opts.format }
    },
    unsubscribe: async () => {
      const had = !!streamSub
      streamSub = null
      return { unsubscribed: had }
    },
  }
}

// Probe at module load (function ref only — invoked on the host capability mesh when node-mesh is present).
registerLocalHostSlotProbe('speech.mic', () => canUseNativeMicRecord())
