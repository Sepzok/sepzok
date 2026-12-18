import { createPlayableAudioUrl } from '../../../src/lib/speech/audioCodecHost.ts'
import { invokeHostSpeechSynthesis } from '../../speech-capture/web/gatewaySpeechInvoke.ts'
import {
  isOnDeviceSpeechPlaybackActive,
  stopOnDeviceSpeechPlayback,
  subscribeOnDeviceSpeechNative,
} from '../../ondevice-engine-sherpa/web/ondevice/infer.ts'

export type PlayHostTtsReason = 'empty' | 'unavailable' | 'failed' | 'cancelled'

export type PlayHostTtsResult =
  | { ok: true }
  | { ok: false; reason: PlayHostTtsReason; error?: unknown }

export type PlayHostTtsDeps = {
  synthesize?: typeof invokeHostSpeechSynthesis
  createAudio?: (src: string) => HTMLAudioElement
  onEnded?: () => void
  speaker?: string
  /** Test hook: count / assert native stop after a stale play:true synthesize. */
  stopNative?: () => void
}

let current: HTMLAudioElement | null = null
let currentRevoke: (() => void) | null = null
let nativePlaying = false
let nativeEndedUnsub: (() => void) | null = null
let playSeq = 0
/** Settles after each host synthesize attempt so a newer line can skip stale work. */
let hostSynthTail: Promise<void> = Promise.resolve()
const playingListeners = new Set<(playing: boolean) => void>()
const holdListeners = new Set<(held: boolean) => void>()
/** Do not play while the user is talking into an open mic. */
export const HOST_TTS_BARGE_MS = 800
let bargeUntil = 0
let bargeTimer: ReturnType<typeof setTimeout> | null = null
/** Create-replay / CDP e2e: skip synthesize so the WebView main thread stays free. */
let labMuted = false

export function setHostTtsLabMuted(muted: boolean): void {
  labMuted = Boolean(muted)
  if (labMuted) stopHostTts()
}

export function isHostTtsLabMuted(): boolean {
  return labMuted
}

function notifyHostTtsPlaying(): void {
  const playing = isHostTtsPlaying()
  for (const listener of playingListeners) listener(playing)
}

function detachNativePlayback(): void {
  nativeEndedUnsub?.()
  nativeEndedUnsub = null
  nativePlaying = false
  stopOnDeviceSpeechPlayback()
}

function releaseHtmlAudio(): void {
  currentRevoke?.()
  currentRevoke = null
  if (!current) return
  current.pause()
  current.src = ''
  current = null
}

function releaseCurrent(): void {
  detachNativePlayback()
  releaseHtmlAudio()
}

export function subscribeHostTtsPlaying(
  listener: (playing: boolean) => void,
): () => void {
  playingListeners.add(listener)
  listener(isHostTtsPlaying())
  return () => {
    playingListeners.delete(listener)
  }
}

export function stopHostTts(): void {
  playSeq += 1
  releaseCurrent()
  notifyHostTtsPlaying()
}

export function shouldHoldHostTts(input: {
  userSpokeAt: number | null
  now: number
  holding?: boolean
  holdMs?: number
}): boolean {
  if (input.holding) return true
  if (input.userSpokeAt == null) return false
  return input.now - input.userSpokeAt < (input.holdMs ?? HOST_TTS_BARGE_MS)
}

export function isHostTtsHeld(now = Date.now()): boolean {
  return now < bargeUntil
}

function notifyHostTtsHold(): void {
  const held = isHostTtsHeld()
  for (const listener of holdListeners) listener(held)
}

function armBargeExpiry(ms: number): void {
  if (bargeTimer != null) clearTimeout(bargeTimer)
  bargeTimer = setTimeout(() => {
    bargeTimer = null
    notifyHostTtsHold()
  }, Math.max(0, ms))
}

/** User speech into the open mic: stop playback and refuse new lines for a beat. */
export function noteHostTtsUserSpeech(
  at = Date.now(),
  holdMs = HOST_TTS_BARGE_MS,
): void {
  bargeUntil = at + holdMs
  if (isHostTtsPlaying()) stopHostTts()
  notifyHostTtsHold()
  armBargeExpiry(holdMs)
}

export function clearHostTtsUserSpeech(): void {
  bargeUntil = 0
  if (bargeTimer != null) {
    clearTimeout(bargeTimer)
    bargeTimer = null
  }
  notifyHostTtsHold()
}

export function subscribeHostTtsHold(
  listener: (held: boolean) => void,
): () => void {
  holdListeners.add(listener)
  listener(isHostTtsHeld())
  return () => {
    holdListeners.delete(listener)
  }
}

export function isHostTtsPlaying(): boolean {
  return nativePlaying || Boolean(current && !current.paused)
}

function armNativePlayback(seq: number, onEnded?: () => void): void {
  nativePlaying = true
  nativeEndedUnsub?.()
  nativeEndedUnsub = subscribeOnDeviceSpeechNative((ev) => {
    if (ev.event !== 'playback') return
    if (seq !== playSeq) return
    if (ev.phase !== 'ended' && ev.phase !== 'stopped') return
    nativePlaying = false
    nativeEndedUnsub?.()
    nativeEndedUnsub = null
    notifyHostTtsPlaying()
    if (ev.phase === 'ended' && seq === playSeq) onEnded?.()
  })
  const status = isOnDeviceSpeechPlaybackActive()
  if (status === true) return
  nativePlaying = false
  nativeEndedUnsub?.()
  nativeEndedUnsub = null
  if (status === false) onEnded?.()
}

export function canSpeakHostTtsText(text: string): boolean {
  return Boolean(String(text || '').trim())
}

function defaultCreateAudio(src: string): HTMLAudioElement {
  if (typeof Audio === 'undefined') {
    throw new Error('Audio unavailable')
  }
  return new Audio(src)
}

/** Play text via the same host TTS slot Studio / first-run already use. */
export async function playHostTts(
  text: string,
  deps: PlayHostTtsDeps = {},
): Promise<PlayHostTtsResult> {
  const trimmed = String(text || '').trim()
  if (!trimmed) return { ok: false, reason: 'empty' }
  if (labMuted || isHostTtsHeld()) return { ok: false, reason: 'cancelled' }

  const seq = ++playSeq
  releaseCurrent()
  notifyHostTtsPlaying()

  let releaseSynth!: () => void
  const slot = new Promise<void>((resolve) => {
    releaseSynth = resolve
  })
  const prev = hostSynthTail
  hostSynthTail = slot
  let releasedSynth = false
  const finishSynth = () => {
    if (releasedSynth) return
    releasedSynth = true
    releaseSynth()
  }

  const synthesize = deps.synthesize ?? invokeHostSpeechSynthesis
  const createAudio = deps.createAudio ?? defaultCreateAudio

  try {
    await prev
    if (seq !== playSeq) return { ok: false, reason: 'cancelled' }

    const data = await synthesize({
      text: trimmed,
      speaker: deps.speaker,
      play: true,
    })
    const haltNative = () => {
      nativeEndedUnsub?.()
      nativeEndedUnsub = null
      nativePlaying = false
      ;(deps.stopNative ?? stopOnDeviceSpeechPlayback)()
    }
    if (seq !== playSeq || isHostTtsHeld()) {
      if (data.played) haltNative()
      return { ok: false, reason: 'cancelled' }
    }
    if (data.spoken) {
      finishSynth()
      releaseCurrent()
      notifyHostTtsPlaying()
      if (seq === playSeq) deps.onEnded?.()
      return { ok: true }
    }
    if (data.played) {
      if (isHostTtsHeld() || seq !== playSeq) {
        haltNative()
        return { ok: false, reason: 'cancelled' }
      }
      finishSynth()
      releaseHtmlAudio()
      armNativePlayback(seq, deps.onEnded)
      notifyHostTtsPlaying()
      return { ok: true }
    }
    if (!data.audioBase64) return { ok: false, reason: 'unavailable' }
    finishSynth()

    const mime = data.mimeType || 'audio/wav'
    const playable = await createPlayableAudioUrl(data.audioBase64, mime)
    if (seq !== playSeq || isHostTtsHeld()) {
      playable.revoke()
      return { ok: false, reason: 'cancelled' }
    }
    releaseCurrent()
    const audio = createAudio(playable.url)
    current = audio
    currentRevoke = playable.revoke
    audio.onended = () => {
      if (current === audio) {
        current = null
        currentRevoke?.()
        currentRevoke = null
      }
      notifyHostTtsPlaying()
      if (seq === playSeq) deps.onEnded?.()
    }
    if (isHostTtsHeld() || seq !== playSeq) {
      releaseCurrent()
      notifyHostTtsPlaying()
      return { ok: false, reason: 'cancelled' }
    }
    await audio.play()
    notifyHostTtsPlaying()
    if (seq !== playSeq) return { ok: false, reason: 'cancelled' }
    return { ok: true }
  } catch (error) {
    if (seq !== playSeq) return { ok: false, reason: 'cancelled' }
    const raw =
      error instanceof Error ? error.message || error.name : String(error ?? '')
    if (/Audio unavailable|preview|unpaired|not paired|未配对|无桥/i.test(raw)) {
      return { ok: false, reason: 'unavailable', error }
    }
    return { ok: false, reason: 'failed', error }
  } finally {
    finishSynth()
  }
}
