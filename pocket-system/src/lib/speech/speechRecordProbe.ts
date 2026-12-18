/**
 * Live mic probe / stream contract for sepzok.speech.record().
 * Host supplies data; light apps compute spectrum / pitch / dB themselves.
 */

export const SPEECH_PROBE_SAMPLE_RATE = 16_000

export const SPEECH_PROBE_LENGTHS = [256, 512, 1024, 2048] as const
export const SPEECH_PROBE_BAR_COUNTS = [16, 32, 64] as const
export const SPEECH_STREAM_HOP_MS = [20, 40, 60] as const
export const SPEECH_STREAM_FORMATS = ['pcm_s16le_b64', 'f32'] as const

export type SpeechProbeDetail = 'rms' | 'bars' | 'samples'
export type SpeechStreamFormat = (typeof SPEECH_STREAM_FORMATS)[number]

export type SpeechProbeOpts = {
  detail: SpeechProbeDetail
  length: number
  barCount: number
}

export type SpeechSubscribeOpts = {
  hopMs: number
  format: SpeechStreamFormat
}

export type SpeechProbeResult =
  | { sampleRate: number; detail: 'rms'; rms: number }
  | { sampleRate: number; detail: 'bars'; bars: number[]; barCount: number }
  | {
      sampleRate: number
      detail: 'samples'
      samples: number[]
      length: number
    }

export type SpeechRecordChunk = {
  source: 'sepzok-speech-record'
  type: 'chunk'
  sessionId: string
  sampleRate: number
  hopMs: number
  format: SpeechStreamFormat
  seq: number
  dropped: number
  /** Int16 LE base64 when format is pcm_s16le_b64 */
  pcmBase64?: string
  /** Float samples in [-1,1] when format is f32 */
  samples?: number[]
}

const DETAIL_SET = new Set<string>(['rms', 'bars', 'samples'])
const FORMAT_SET = new Set<string>(SPEECH_STREAM_FORMATS)

export function clampToAllowlist(
  value: number,
  allow: readonly number[],
  fallback: number,
): number {
  if (!Number.isFinite(value) || allow.length === 0) return fallback
  let best = allow[0]!
  let bestDist = Math.abs(value - best)
  for (let i = 1; i < allow.length; i++) {
    const v = allow[i]!
    const d = Math.abs(value - v)
    if (d < bestDist) {
      best = v
      bestDist = d
    }
  }
  return best
}

export function normalizeProbeOpts(
  params: Record<string, unknown> | null | undefined,
): SpeechProbeOpts {
  const raw = params && typeof params === 'object' ? params : {}
  const detailRaw = String(raw.detail ?? 'rms').trim()
  if (detailRaw && !DETAIL_SET.has(detailRaw)) {
    throw new Error(`未知 probe detail：${detailRaw}`)
  }
  const detail = (detailRaw || 'rms') as SpeechProbeDetail
  const length = clampToAllowlist(
    Number(raw.length),
    SPEECH_PROBE_LENGTHS,
    1024,
  )
  const barCount = clampToAllowlist(
    Number(raw.barCount),
    SPEECH_PROBE_BAR_COUNTS,
    32,
  )
  return { detail, length, barCount }
}

export function normalizeSubscribeOpts(
  params: Record<string, unknown> | null | undefined,
): SpeechSubscribeOpts {
  const raw = params && typeof params === 'object' ? params : {}
  const formatRaw = String(raw.format ?? 'pcm_s16le_b64').trim()
  if (formatRaw && !FORMAT_SET.has(formatRaw)) {
    throw new Error(`未知 stream format：${formatRaw}`)
  }
  const format = (formatRaw || 'pcm_s16le_b64') as SpeechStreamFormat
  const hopMs = clampToAllowlist(Number(raw.hopMs), SPEECH_STREAM_HOP_MS, 40)
  return { hopMs, format }
}

export function samplesPerHop(sampleRate: number, hopMs: number): number {
  return Math.max(1, Math.round((sampleRate * hopMs) / 1000))
}

/**
 * Live-stream backpressure when several hops are already buffered:
 * drop intermediates, emit only the latest. Matches host recordWav / native.
 */
export function drainStreamHops(
  pendingSamples: number,
  hopSamples: number,
): { emitted: number; dropped: number; remaining: number } {
  const need = Math.max(1, hopSamples)
  let pending = Math.max(0, pendingSamples)
  let emitted = 0
  let dropped = 0
  while (pending >= need) {
    pending -= need
    if (pending >= need) dropped += 1
    else emitted += 1
  }
  return { emitted, dropped, remaining: pending }
}

/** Peak envelope bars from mono float samples in [-1,1]. */
export function peakBarsFromFloat(
  samples: ArrayLike<number>,
  barCount: number,
): number[] {
  const n = samples.length
  const bars = new Array<number>(barCount).fill(0)
  if (n <= 0 || barCount <= 0) return bars
  for (let b = 0; b < barCount; b++) {
    const start = Math.floor((b * n) / barCount)
    const end = Math.floor(((b + 1) * n) / barCount)
    let peak = 0
    for (let i = start; i < end; i++) {
      const a = Math.abs(samples[i] ?? 0)
      if (a > peak) peak = a
    }
    bars[b] = peak > 1 ? 1 : peak
  }
  return bars
}

export function recentFloatWindow(
  samples: ArrayLike<number>,
  length: number,
): number[] {
  const n = samples.length
  const take = Math.max(0, Math.min(length, n))
  const out = new Array<number>(length).fill(0)
  const start = n - take
  for (let i = 0; i < take; i++) {
    const v = samples[start + i] ?? 0
    out[length - take + i] = v > 1 ? 1 : v < -1 ? -1 : v
  }
  return out
}

export function rmsFromFloat(samples: ArrayLike<number>): number {
  const n = samples.length
  if (n <= 0) return 0
  let sum = 0
  for (let i = 0; i < n; i++) {
    const v = samples[i] ?? 0
    sum += v * v
  }
  const r = Math.sqrt(sum / n)
  return Number.isFinite(r) && r > 0 ? r : 0
}

export function floatToS16leBytes(samples: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(samples.length * 2)
  const view = new DataView(out.buffer)
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i] ?? 0))
    const s = x < 0 ? Math.round(x * 0x8000) : Math.round(x * 0x7fff)
    view.setInt16(i * 2, s, true)
  }
  return out
}

export function s16leBytesToFloat(pcm: Uint8Array): Float32Array {
  const n = Math.floor(pcm.length / 2)
  const out = new Float32Array(n)
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  for (let i = 0; i < n; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768
  }
  return out
}

export function buildProbeFromFloat(
  samples: ArrayLike<number>,
  sampleRate: number,
  opts: SpeechProbeOpts,
): SpeechProbeResult {
  if (opts.detail === 'rms') {
    const window = Math.min(
      samples.length,
      Math.max(1, Math.round((sampleRate * 80) / 1000)),
    )
    const start = Math.max(0, samples.length - window)
    const slice: number[] = []
    for (let i = start; i < samples.length; i++) slice.push(samples[i] ?? 0)
    return {
      sampleRate,
      detail: 'rms',
      rms: rmsFromFloat(slice),
    }
  }
  if (opts.detail === 'bars') {
    const window = Math.min(
      samples.length,
      Math.max(opts.barCount * 8, Math.round((sampleRate * 200) / 1000)),
    )
    const start = Math.max(0, samples.length - window)
    const slice: number[] = []
    for (let i = start; i < samples.length; i++) slice.push(samples[i] ?? 0)
    const bars = peakBarsFromFloat(slice, opts.barCount)
    return {
      sampleRate,
      detail: 'bars',
      bars,
      barCount: bars.length,
    }
  }
  const window = recentFloatWindow(samples, opts.length)
  return {
    sampleRate,
    detail: 'samples',
    samples: window,
    length: window.length,
  }
}
