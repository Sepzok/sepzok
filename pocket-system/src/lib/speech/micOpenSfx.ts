/**
 * Short cue when the microphone actually opens (after permission).
 * Two-tone listen chime.
 * First auto-open in a scene plays immediately so a silent latch does not startle.
 */

let ctx: AudioContext | null = null
let activeScene: string | null = null
const cuedScenes = new Set<string>()
let skipNextOpenSfx = false

function audioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext ||
    null
  )
}

function getCtx(): AudioContext | null {
  const AC = audioContextClass()
  if (!AC) return null
  if (!ctx) ctx = new AC()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export function primeMicOpenSfx(): void {
  getCtx()
}

function scheduleMicOpenTones(audio: AudioContext): boolean {
  try {
    const t0 = audio.currentTime + 0.004
    const out = audio.createGain()
    out.gain.value = 1
    out.connect(audio.destination)
    tone(audio, out, t0, 0.07, 0.09, 880, 980)
    tone(audio, out, t0 + 0.06, 0.09, 0.07, 1174, 1320)
    return true
  } catch {
    return false
  }
}

function playHtmlBeep(): boolean {
  if (typeof Audio === 'undefined') return false
  try {
    const audio = new Audio(MIC_OPEN_BEEP_WAV)
    audio.volume = 0.7
    void audio.play()
    return true
  } catch {
    return false
  }
}

export function playMicOpenSfx(): boolean {
  const audio = getCtx()
  if (audio?.state === 'running') return scheduleMicOpenTones(audio)
  if (audio?.state === 'suspended') {
    void audio.resume().then(() => {
      if (audio.state === 'running') scheduleMicOpenTones(audio)
      else playHtmlBeep()
    })
  }
  return playHtmlBeep()
}

/** Mark this scene current. Does not clear other scenes' first-open claims. */
export function beginAutoSpeechScene(sceneKey: string): void {
  const key = sceneKey.trim()
  if (!key) return
  activeScene = key
}

export function endAutoSpeechScene(sceneKey: string): void {
  const key = sceneKey.trim()
  if (!key || activeScene !== key) return
  cuedScenes.delete(key)
  activeScene = null
}

export function autoSpeechSceneKey(sceneKey?: string): string {
  return (sceneKey ?? activeScene ?? '').trim()
}

/**
 * First auto-open (or first listen/record) in this scene. Later opens keep
 * the after-mic chime from startWavRecording.
 */
export function playFirstAutoSpeechCue(sceneKey?: string): boolean {
  const key = autoSpeechSceneKey(sceneKey)
  if (!key) return false
  if (cuedScenes.has(key)) return false
  cuedScenes.add(key)
  const played = playMicOpenSfx()
  // Only suppress the after-open chime when tones actually started.
  skipNextOpenSfx = played && ctx?.state === 'running'
  return played
}

export function consumeSkipNextMicOpenSfx(): boolean {
  const skip = skipNextOpenSfx
  skipNextOpenSfx = false
  return skip
}

export function resetMicOpenSfxForTests(): void {
  ctx = null
  activeScene = null
  cuedScenes.clear()
  skipNextOpenSfx = false
}

function envGain(
  audio: AudioContext,
  start: number,
  attack: number,
  duration: number,
  peak: number,
): GainNode {
  const gain = audio.createGain()
  const t1 = start + attack
  const t2 = start + duration
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t1)
  gain.gain.exponentialRampToValueAtTime(0.0001, t2)
  return gain
}

function tone(
  audio: AudioContext,
  dest: AudioNode,
  start: number,
  duration: number,
  peak: number,
  fromHz: number,
  toHz: number,
): void {
  const osc = audio.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(fromHz, start)
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), start + duration)
  const gain = envGain(audio, start, 0.006, duration, peak)
  osc.connect(gain).connect(dest)
  osc.start(start)
  osc.stop(start + duration + 0.02)
}

/** Tiny PCM WAV so auto-open still beeps when AudioContext stays locked. */
export const MIC_OPEN_BEEP_WAV = (() => {
  const rate = 16_000
  const frames = Math.floor(rate * 0.18)
  const pcm = new Int16Array(frames)
  const blips = [
    { hz: 880, start: 0, dur: 0.07 },
    { hz: 1174, start: 0.06, dur: 0.09 },
  ]
  for (const blip of blips) {
    const i0 = Math.floor(blip.start * rate)
    const len = Math.floor(blip.dur * rate)
    for (let i = 0; i < len && i0 + i < frames; i++) {
      const env = Math.min(1, i / 64) * Math.min(1, (len - i) / 96)
      pcm[i0 + i] += Math.round(
        Math.sin((2 * Math.PI * blip.hz * i) / rate) * 0.32 * env * 32767,
      )
    }
  }
  const bytes = new Uint8Array(44 + pcm.byteLength)
  const view = new DataView(bytes.buffer)
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i)
  }
  ascii(0, 'RIFF')
  view.setUint32(4, 36 + pcm.byteLength, true)
  ascii(8, 'WAVE')
  ascii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, pcm.byteLength, true)
  bytes.set(new Uint8Array(pcm.buffer), 44)
  return `data:audio/wav;base64,${bytesToBase64(bytes)}`
})()

function bytesToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0
    const b = bytes[i + 1] ?? 0
    const c = bytes[i + 2] ?? 0
    const n = (a << 16) | (b << 8) | c
    out += chars[(n >> 18) & 63]
    out += chars[(n >> 12) & 63]
    out += i + 1 < bytes.length ? chars[(n >> 6) & 63] : '='
    out += i + 2 < bytes.length ? chars[n & 63] : '='
  }
  return out
}
