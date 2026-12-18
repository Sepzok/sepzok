import { speechRmsForPresenceLevel } from './pcmDenoise.ts'

export const SPEECH_MIC_LEVEL_EVENT = 'sepzok-speech-mic-level'

export type SpeechMicLevelDetail = {
  rms: number
  active: boolean
}

const METER_MIN_RMS = 0.0004
const METER_MAX_RMS = 0.25

export function rmsFloat(samples: ArrayLike<number>): number {
  const n = samples.length
  if (n <= 0) return 0
  let sum = 0
  for (let i = 0; i < n; i++) {
    const v = samples[i] ?? 0
    sum += v * v
  }
  return Math.sqrt(sum / n)
}

export function rmsS16le(pcm: Uint8Array, windowSamples = 0): number {
  const n = Math.floor(pcm.length / 2)
  if (n <= 0) return 0
  const take = windowSamples > 0 ? Math.min(n, windowSamples) : n
  const start = n - take
  let sum = 0
  for (let i = start; i < n; i++) {
    const lo = pcm[i * 2] ?? 0
    const hi = pcm[i * 2 + 1] ?? 0
    const s = ((hi << 24 >> 16) | lo) / 32768
    sum += s * s
  }
  return Math.sqrt(sum / take)
}

/** Map RMS onto a 0–100 meter. Log scale so quiet talk is still visible. */
export function micMeterPct(rms: number): number {
  const min = Math.log(METER_MIN_RMS)
  const max = Math.log(METER_MAX_RMS)
  const v = Math.log(Math.max(METER_MIN_RMS, rms))
  return Math.round(100 * Math.min(1, Math.max(0, (v - min) / (max - min))))
}

export function micMeterThresholdPct(presenceLevel: unknown): number {
  return micMeterPct(speechRmsForPresenceLevel(presenceLevel))
}

export function emitSpeechMicLevel(rms: number, active: boolean): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(SPEECH_MIC_LEVEL_EVENT, {
      detail: { rms, active } satisfies SpeechMicLevelDetail,
    }),
  )
}
