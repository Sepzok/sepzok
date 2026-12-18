/** Conservative ASR capture denoise: 100 Hz high-pass + pause gate.
 * `hasSpeechLikeSignal` rejects flat ambient; quiet talk still goes to ASR.
 */

const HIGHPASS_HZ = 100
const FRAME_MS = 20
const GATE_FLOOR = 0.12
/** RMS above this is never treated as a pause (soft speech / consonants). */
const GATE_ABS_CEILING = 0.02
const GATE_SMOOTH_MS = 5

export function rms(x: Float32Array): number {
  if (!x.length) return 0
  let sum = 0
  for (let i = 0; i < x.length; i++) {
    const v = x[i] ?? 0
    sum += v * v
  }
  return Math.sqrt(sum / x.length)
}

export function highPassInPlace(
  x: Float32Array,
  sampleRate: number,
  cutoffHz = HIGHPASS_HZ,
): void {
  if (x.length < 3 || sampleRate <= 0 || cutoffHz <= 0) return
  const w0 = (2 * Math.PI * cutoffHz) / sampleRate
  const cosw = Math.cos(w0)
  const alpha = Math.sin(w0) / Math.SQRT2
  const b0 = (1 + cosw) / 2
  const b1 = -(1 + cosw)
  const b2 = (1 + cosw) / 2
  const a0 = 1 + alpha
  const a1 = -2 * cosw
  const a2 = 1 - alpha
  const c0 = b0 / a0
  const c1 = b1 / a0
  const c2 = b2 / a0
  const d1 = a1 / a0
  const d2 = a2 / a0
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    const xi = x[i] ?? 0
    const yi = c0 * xi + c1 * x1 + c2 * x2 - d1 * y1 - d2 * y2
    x[i] = yi
    x2 = x1
    x1 = xi
    y2 = y1
    y1 = yi
  }
}

export function gatePausesInPlace(x: Float32Array, sampleRate: number): void {
  const frame = Math.max(1, Math.round((sampleRate * FRAME_MS) / 1000))
  const nFrames = Math.floor(x.length / frame)
  if (nFrames < 8) return
  const levels = new Float32Array(nFrames)
  for (let f = 0; f < nFrames; f++) {
    let sum = 0
    const start = f * frame
    for (let i = 0; i < frame; i++) {
      const v = x[start + i] ?? 0
      sum += v * v
    }
    levels[f] = Math.sqrt(sum / frame)
  }
  const sorted = Float32Array.from(levels).sort()
  const p15 = sorted[Math.round(0.15 * (nFrames - 1))] ?? 0
  const p50 = sorted[Math.round(0.5 * (nFrames - 1))] ?? 0
  if (p50 <= 1e-6 || p15 >= GATE_ABS_CEILING || p15 * 4 > p50) return
  const threshold = Math.max(
    Math.min(p15 * 3, p50 * 0.6, GATE_ABS_CEILING),
    p15 + 1e-8,
  )
  const targets = new Float32Array(nFrames)
  let anyGate = false
  for (let f = 0; f < nFrames; f++) {
    const level = levels[f] ?? 0
    let gain = 1
    if (level >= GATE_ABS_CEILING) gain = 1
    else if (level <= p15) gain = GATE_FLOOR
    else if (level < threshold) {
      const t = Math.min(1, Math.max(0, (level - p15) / (threshold - p15)))
      gain = GATE_FLOOR + (1 - GATE_FLOOR) * t * t
    }
    targets[f] = gain
    if (gain < 0.999) anyGate = true
  }
  if (!anyGate) return
  applySmoothedGains(x, sampleRate, frame, targets)
}

/** Attenuate frames louder than the ceiling so a nearby shout does not swamp ASR. */
export function gatePeaksInPlace(
  x: Float32Array,
  sampleRate: number,
  ceilRms: number,
): void {
  if (!(ceilRms > 0) || !x.length || sampleRate <= 0) return
  const frame = Math.max(1, Math.round((sampleRate * FRAME_MS) / 1000))
  const nFrames = Math.floor(x.length / frame)
  if (nFrames < 4) return
  const knee = ceilRms * 0.85
  const targets = new Float32Array(nFrames)
  let anyGate = false
  for (let f = 0; f < nFrames; f++) {
    let sum = 0
    const start = f * frame
    for (let i = 0; i < frame; i++) {
      const v = x[start + i] ?? 0
      sum += v * v
    }
    const level = Math.sqrt(sum / frame)
    let gain = 1
    if (level >= ceilRms) gain = Math.min(1, PEAK_TARGET / Math.max(level, 1e-8))
    else if (level > knee && ceilRms > knee) {
      const t = Math.min(1, Math.max(0, (level - knee) / (ceilRms - knee)))
      const floorGain = Math.min(1, PEAK_TARGET / Math.max(level, 1e-8))
      gain = 1 - (1 - floorGain) * t * t
    }
    targets[f] = gain
    if (gain < 0.999) anyGate = true
  }
  if (!anyGate) return
  applySmoothedGains(x, sampleRate, frame, targets)
}

function applySmoothedGains(
  x: Float32Array,
  sampleRate: number,
  frame: number,
  targets: Float32Array,
): void {
  const alpha = 1 - Math.exp(-1 / ((sampleRate * GATE_SMOOTH_MS) / 1000))
  let g = targets[0] ?? 1
  let i = 0
  for (let f = 0; f < targets.length; f++) {
    const target = targets[f] ?? 1
    const end = Math.min(x.length, (f + 1) * frame)
    while (i < end) {
      g += (target - g) * alpha
      x[i] = (x[i] ?? 0) * g
      i++
    }
  }
  const last = targets[targets.length - 1] ?? 1
  while (i < x.length) {
    g += (last - g) * alpha
    x[i] = (x[i] ?? 0) * g
    i++
  }
}

export function denoisePcmFloat(input: Float32Array, sampleRate: number): Float32Array {
  if (!input.length || sampleRate <= 0) return input
  const x = input.slice()
  highPassInPlace(x, sampleRate, HIGHPASS_HZ)
  gatePausesInPlace(x, sampleRate)
  return x
}

const PRESENCE_FRAME_MS = 20
const MIN_CLIP_MS = 160
const MIN_BURST_MS = 160
const MIN_RUN_MS = 80
/**
 * Quiet continuous speech (轻声说话 / whisper) is low-modulation: frame RMS
 * barely moves, so cv/range land far below the levels normal speech reaches.
 * Keep the bar low enough that soft talk passes while flat fan/AC/tone still
 * fails (fan cv ≈ 0.03, range ≈ 1.05).
 */
const STEADY_CV = 0.07
const STEADY_RANGE = 1.4
const BURST_RELATIVE = 2.2
const RMS_QUIET = 0.001
const RMS_MID = 0.004
const RMS_LOUD = 0.018
const RMS_CEIL_LO = 0.02
const RMS_CEIL_MID = 0.08
const RMS_CEIL_HI = 0.25
/** Over-ceiling frames are pulled below the default speech floor. */
const PEAK_TARGET = 0.003

export const ASR_PRESENCE_LEVEL_MIN = 0
export const ASR_PRESENCE_LEVEL_MAX = 100
export const ASR_PRESENCE_LEVEL_DEFAULT = 50
export const ASR_PRESENCE_CEIL_DEFAULT = 88
export const ASR_PRESENCE_BAND_GAP = 8

export function clampAsrPresenceLevel(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n)) return ASR_PRESENCE_LEVEL_DEFAULT
  return Math.round(
    Math.min(ASR_PRESENCE_LEVEL_MAX, Math.max(ASR_PRESENCE_LEVEL_MIN, n)),
  )
}

export function clampAsrPresenceCeil(
  raw: unknown,
  fallback = ASR_PRESENCE_CEIL_DEFAULT,
): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.round(
    Math.min(ASR_PRESENCE_LEVEL_MAX, Math.max(ASR_PRESENCE_LEVEL_MIN, n)),
  )
}

/** Keep a usable gap so the two ticks cannot sit on top of each other. */
export function clampAsrPresenceBand(
  floorRaw: unknown,
  ceilRaw: unknown,
  prefer: 'floor' | 'ceil' = 'floor',
): { floor: number; ceil: number } {
  const floor = clampAsrPresenceLevel(floorRaw)
  const ceil = clampAsrPresenceCeil(ceilRaw)
  if (ceil >= floor + ASR_PRESENCE_BAND_GAP) return { floor, ceil }
  if (prefer === 'floor') {
    const nextCeil = Math.min(ASR_PRESENCE_LEVEL_MAX, floor + ASR_PRESENCE_BAND_GAP)
    if (nextCeil >= floor + ASR_PRESENCE_BAND_GAP) return { floor, ceil: nextCeil }
    return { floor, ceil: ASR_PRESENCE_LEVEL_MAX }
  }
  const nextFloor = Math.max(ASR_PRESENCE_LEVEL_MIN, ceil - ASR_PRESENCE_BAND_GAP)
  if (ceil >= nextFloor + ASR_PRESENCE_BAND_GAP) return { floor: nextFloor, ceil }
  return { floor: ASR_PRESENCE_LEVEL_MIN, ceil }
}

/** 0 = quieter speech still counts; 100 = need a louder clip. 50 = current default. */
export function speechRmsForPresenceLevel(level: unknown): number {
  const t = clampAsrPresenceLevel(level) / 100
  if (t <= 0.5) return RMS_QUIET + (RMS_MID - RMS_QUIET) * (t / 0.5)
  return RMS_MID + (RMS_LOUD - RMS_MID) * ((t - 0.5) / 0.5)
}

/** 0 = even moderate talk is too loud; 100 = only near-clipping counts. */
export function speechRmsForCeilingLevel(level: unknown): number {
  const t = clampAsrPresenceCeil(level) / 100
  if (t <= 0.5) return RMS_CEIL_LO + (RMS_CEIL_MID - RMS_CEIL_LO) * (t / 0.5)
  return RMS_CEIL_MID + (RMS_CEIL_HI - RMS_CEIL_MID) * ((t - 0.5) / 0.5)
}

export function softMeanForPresenceLevel(level: unknown): number {
  return speechRmsForPresenceLevel(level) * 0.5
}

function frameRms(x: Float32Array, start: number, len: number): number {
  let sum = 0
  const end = start + len
  for (let i = start; i < end; i++) {
    const v = x[i] ?? 0
    sum += v * v
  }
  return Math.sqrt(sum / len)
}

export type SpeechPresence = {
  accepted: boolean
  level: number
  speechRms: number
  mean: number
  cv: number
  p85: number
  burstMs: number
}

function emptyPresence(level: number, speechRms: number): SpeechPresence {
  return {
    accepted: false,
    level,
    speechRms,
    mean: 0,
    cv: 0,
    p85: 0,
    burstMs: 0,
  }
}

/**
 * Frame-energy gate before ASR. Rejects flat fan/AC/room tone and rumble.
 * Quiet talk still passes: the old 0.012 RMS floor treated distant / soft
 * speech as ambient and returned chars=0 without invoking the model.
 */
export function measureSpeechPresence(
  input: Float32Array,
  sampleRate: number,
  presenceLevel: unknown = ASR_PRESENCE_LEVEL_DEFAULT,
): SpeechPresence {
  const level = clampAsrPresenceLevel(presenceLevel)
  const speechRms = speechRmsForPresenceLevel(level)
  const softMean = softMeanForPresenceLevel(level)
  if (!input.length || sampleRate <= 0) return emptyPresence(level, speechRms)
  if ((input.length / sampleRate) * 1000 < MIN_CLIP_MS) {
    return emptyPresence(level, speechRms)
  }
  const x = input.slice()
  highPassInPlace(x, sampleRate, HIGHPASS_HZ)
  const frame = Math.max(1, Math.round((sampleRate * PRESENCE_FRAME_MS) / 1000))
  const nFrames = Math.floor(x.length / frame)
  if (nFrames < 6) return emptyPresence(level, speechRms)
  const levels = new Float32Array(nFrames)
  for (let f = 0; f < nFrames; f++) {
    levels[f] = frameRms(x, f * frame, frame)
  }
  let sum = 0
  let sumSq = 0
  for (let i = 0; i < nFrames; i++) {
    const v = levels[i] ?? 0
    sum += v
    sumSq += v * v
  }
  const mean = sum / nFrames
  const variance = Math.max(0, sumSq / nFrames - mean * mean)
  const cv = Math.sqrt(variance) / Math.max(mean, 1e-8)
  const sorted = Float32Array.from(levels).sort()
  const p15 = sorted[Math.round(0.15 * (nFrames - 1))] ?? 0
  const p85 = sorted[Math.round(0.85 * (nFrames - 1))] ?? 0
  const range = p85 / Math.max(p15, 1e-8)
  const burstThresh = Math.max(speechRms, p15 * BURST_RELATIVE)
  let burstMs = 0
  let run = 0
  let longest = 0
  for (let f = 0; f < nFrames; f++) {
    const level = levels[f] ?? 0
    if (level >= burstThresh) {
      burstMs += PRESENCE_FRAME_MS
      run += PRESENCE_FRAME_MS
      if (run > longest) longest = run
    } else {
      run = 0
    }
  }
  const accepted =
    (cv >= STEADY_CV || range >= STEADY_RANGE) &&
    ((longest >= MIN_RUN_MS && burstMs >= MIN_BURST_MS) ||
      (p85 >= speechRms && mean >= softMean))
  return { accepted, level, speechRms, mean, cv, p85, burstMs }
}

export function hasSpeechLikeSignal(
  input: Float32Array,
  sampleRate: number,
  presenceLevel: unknown = ASR_PRESENCE_LEVEL_DEFAULT,
): boolean {
  return measureSpeechPresence(input, sampleRate, presenceLevel).accepted
}

export function formatSpeechPresenceSkip(presence: SpeechPresence): string {
  return (
    `skip ambient level=${presence.level} rms=${presence.speechRms.toFixed(4)} ` +
    `mean=${presence.mean.toFixed(4)} cv=${presence.cv.toFixed(3)} ` +
    `p85=${presence.p85.toFixed(4)} burstMs=${presence.burstMs}`
  )
}

function asciiAt(bytes: Uint8Array, offset: number, n: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + n))
}

export function pcmFloatFromWavS16le(
  bytes: Uint8Array,
): { samples: Float32Array; sampleRate: number } | null {
  if (bytes.length < 44) return null
  if (asciiAt(bytes, 0, 4) !== 'RIFF' || asciiAt(bytes, 8, 4) !== 'WAVE') {
    return null
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 12
  let sampleRate = 0
  let bits = 0
  let channels = 0
  let dataOff = -1
  let dataLen = 0
  while (offset + 8 <= bytes.length) {
    const id = asciiAt(bytes, offset, 4)
    const size = view.getUint32(offset + 4, true)
    if (id === 'fmt ' && size >= 16) {
      channels = view.getUint16(offset + 10, true)
      sampleRate = view.getUint32(offset + 12, true)
      bits = view.getUint16(offset + 22, true)
    } else if (id === 'data') {
      dataOff = offset + 8
      dataLen = size
    }
    offset += 8 + size + (size % 2)
    if (dataOff >= 0 && sampleRate > 0) break
  }
  if (dataOff < 0 || bits !== 16 || channels < 1 || sampleRate <= 0) return null
  const n = Math.floor(Math.min(dataLen, bytes.length - dataOff) / 2)
  if (n < 1) return null
  const samples = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    samples[i] = view.getInt16(dataOff + i * 2, true) / 32768
  }
  if (channels === 1) return { samples, sampleRate }
  const mono = new Float32Array(Math.floor(n / channels))
  for (let i = 0; i < mono.length; i++) {
    mono[i] = samples[i * channels] ?? 0
  }
  return { samples: mono, sampleRate }
}

export function pcmFloatFromWavBase64(
  b64: string,
): { samples: Float32Array; sampleRate: number } | null {
  const raw = String(b64 || '').trim()
  if (!raw || typeof atob !== 'function') return null
  try {
    const bin = atob(raw)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return pcmFloatFromWavS16le(bytes)
  } catch {
    return null
  }
}
