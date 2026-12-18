import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ASR_PRESENCE_CEIL_DEFAULT,
  ASR_PRESENCE_LEVEL_DEFAULT,
  clampAsrPresenceBand,
  clampAsrPresenceLevel,
  denoisePcmFloat,
  formatSpeechPresenceSkip,
  gatePausesInPlace,
  gatePeaksInPlace,
  hasSpeechLikeSignal,
  highPassInPlace,
  measureSpeechPresence,
  pcmFloatFromWavBase64,
  pcmFloatFromWavS16le,
  rms,
  speechRmsForCeilingLevel,
  speechRmsForPresenceLevel,
} from './pcmDenoise.ts'
import { encodeWavPcmS16le, floatToS16 } from '../../../plugins/speech-capture/web/recordWav.ts'

function sine(n: number, rate: number, hz: number, amp: number): Float32Array {
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * hz * i) / rate)
  return out
}

describe('pcmDenoise', () => {
  it('high-pass removes DC and rumble', () => {
    const dc = new Float32Array(16_000)
    dc.fill(0.4)
    highPassInPlace(dc, 16_000, 100)
    assert.ok(rms(dc.subarray(2_000)) < 0.02)

    const rumble = sine(16_000, 16_000, 40, 0.25)
    const before = rms(rumble)
    highPassInPlace(rumble, 16_000, 100)
    assert.ok(rms(rumble) / before < 0.2)
  })

  it('attenuates rumble more than a speech-band tone', () => {
    const rate = 16_000
    const rumbleIn = sine(rate, rate, 40, 0.25)
    const speechIn = sine(rate, rate, 280, 0.28)
    const rumbleRatio = rms(denoisePcmFloat(rumbleIn, rate)) / rms(rumbleIn)
    const speechRatio = rms(denoisePcmFloat(speechIn, rate)) / rms(speechIn)
    assert.ok(rumbleRatio < 0.25, `rumble ratio ${rumbleRatio}`)
    assert.ok(speechRatio > 0.7, `speech ratio ${speechRatio}`)
    assert.ok(rumbleRatio < speechRatio)
  })

  it('gates a near-silent lead-in without eating speech', () => {
    const rate = 16_000
    const n = rate
    const orig = new Float32Array(n)
    for (let i = 0; i < n / 2; i++) orig[i] = i % 2 === 0 ? 0.008 : -0.008
    orig.set(sine(n / 2, rate, 280, 0.35), n / 2)
    const x = orig.slice()
    const leadBefore = rms(x.subarray(0, n / 2))
    const speechBefore = rms(x.subarray(n / 2))
    gatePausesInPlace(x, rate)
    assert.ok(rms(x.subarray(0, n / 2)) / leadBefore < 0.4)
    assert.ok(rms(x.subarray(n / 2)) / speechBefore > 0.85)
    let maxJump = 0
    for (let i = 1; i < n / 2; i++) {
      const prev = orig[i - 1] === 0 ? 0 : (x[i - 1] ?? 0) / (orig[i - 1] ?? 1)
      const cur = orig[i] === 0 ? 0 : (x[i] ?? 0) / (orig[i] ?? 1)
      maxJump = Math.max(maxJump, Math.abs(cur - prev))
    }
    assert.ok(maxJump < 0.05, `gain jump ${maxJump}`)
  })

  it('does not gate soft speech when a later word is louder', () => {
    const rate = 16_000
    const n = rate
    const x = new Float32Array(n)
    x.set(sine(n / 2, rate, 280, 0.06), 0)
    x.set(sine(n / 2, rate, 280, 0.35), n / 2)
    const softBefore = rms(x.subarray(0, n / 2))
    gatePausesInPlace(x, rate)
    assert.ok(rms(x.subarray(0, n / 2)) / softBefore > 0.9)
  })

  it('short clip stays same length', () => {
    const x = sine(64, 16_000, 280, 0.2)
    const out = denoisePcmFloat(x, 16_000)
    assert.equal(out.length, x.length)
  })
})

function uttered(
  n: number,
  rate: number,
  hz: number,
  amp: number,
  noise = 0.006,
): Float32Array {
  const out = new Float32Array(n)
  const on1 = Math.floor(n * 0.15)
  const off = Math.floor(n * 0.45)
  const on2 = Math.floor(n * 0.7)
  for (let i = 0; i < n; i++) {
    const speak = (i >= on1 && i < off) || (i >= on2 && i < n * 0.95)
    if (speak) out[i] = amp * Math.sin((2 * Math.PI * hz * i) / rate)
    else out[i] = i % 2 === 0 ? noise : -noise
  }
  return out
}

function whiteNoise(n: number, amp: number, seed = 1): Float32Array {
  const out = new Float32Array(n)
  let s = seed >>> 0
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    out[i] = amp * ((s / 0xffffffff) * 2 - 1)
  }
  return out
}

/** Continuous soft speech: syllable-rate AM, no hard pauses, low-freq rich. */
function mandarinLike(
  n: number,
  rate: number,
  amp: number,
  f0 = 110,
  noise = 0.0025,
): Float32Array {
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / rate
    const syll = 0.65 + 0.35 * Math.abs(Math.sin(2 * Math.PI * 5 * t))
    out[i] =
      amp *
      syll *
      (1.0 * Math.sin((2 * Math.PI * f0 * i) / rate) +
        0.3 * Math.sin((2 * Math.PI * 700 * i) / rate) +
        0.18 * Math.sin((2 * Math.PI * 1500 * i) / rate) +
        0.1 * Math.sin((2 * Math.PI * 2600 * i) / rate))
    if (i % 4 === 0) out[i] += i % 2 === 0 ? noise : -noise
  }
  return out
}

describe('hasSpeechLikeSignal', () => {
  const rate = 16_000

  it('rejects steady ambient and rumble', () => {
    assert.equal(hasSpeechLikeSignal(whiteNoise(rate, 0.04), rate), false)
    assert.equal(hasSpeechLikeSignal(sine(rate, rate, 40, 0.25), rate), false)
    assert.equal(hasSpeechLikeSignal(sine(rate, rate, 280, 0.2), rate), false)
  })

  it('accepts speech-like bursts and keeps soft uttered speech', () => {
    assert.equal(hasSpeechLikeSignal(uttered(rate, rate, 280, 0.28), rate), true)
    assert.equal(hasSpeechLikeSignal(uttered(rate, rate, 280, 0.07), rate), true)
    assert.equal(hasSpeechLikeSignal(uttered(rate, rate, 280, 0.02), rate), true)
    assert.equal(hasSpeechLikeSignal(uttered(rate, rate, 280, 0.015), rate), true)
  })

  it('maps the volume slider onto the RMS floor', () => {
    assert.equal(clampAsrPresenceLevel('x'), ASR_PRESENCE_LEVEL_DEFAULT)
    assert.equal(clampAsrPresenceLevel(-3), 0)
    assert.equal(clampAsrPresenceLevel(140), 100)
    assert.ok(Math.abs(speechRmsForPresenceLevel(50) - 0.004) < 1e-6)
    assert.ok(speechRmsForPresenceLevel(0) < speechRmsForPresenceLevel(50))
    assert.ok(speechRmsForPresenceLevel(100) > speechRmsForPresenceLevel(50))
    assert.ok(speechRmsForCeilingLevel(88) > speechRmsForPresenceLevel(50))
    assert.ok(speechRmsForCeilingLevel(100) > speechRmsForCeilingLevel(50))
    const tight = clampAsrPresenceBand(95, 90, 'floor')
    assert.equal(tight.floor, 95)
    assert.equal(tight.ceil, 100)
    const fromCeil = clampAsrPresenceBand(50, 20, 'ceil')
    assert.equal(fromCeil.ceil, 20)
    assert.equal(fromCeil.floor, 12)
    assert.equal(clampAsrPresenceBand(50, ASR_PRESENCE_CEIL_DEFAULT).ceil, 88)
  })

  it('keeps quiet talk when a nearby shout is gated out', () => {
    const rate = 16_000
    const clip = uttered(rate, rate, 280, 0.02)
    const shoutFrom = Math.floor(rate * 0.48)
    const shoutTo = Math.floor(rate * 0.62)
    for (let i = shoutFrom; i < shoutTo; i++) {
      clip[i] = 0.45 * Math.sin((2 * Math.PI * 280 * i) / rate)
    }
    const gated = clip.slice()
    gatePeaksInPlace(gated, rate, speechRmsForCeilingLevel(50))
    assert.ok(rms(gated.subarray(shoutFrom, shoutTo)) < rms(clip.subarray(shoutFrom, shoutTo)) * 0.35)
    assert.equal(hasSpeechLikeSignal(gated, rate, 50), true)
  })

  it('rejects a shout-only clip after the ceiling gate', () => {
    const rate = 16_000
    const shout = sine(rate, rate, 280, 0.45)
    gatePeaksInPlace(shout, rate, speechRmsForCeilingLevel(40))
    assert.ok(rms(shout) < 0.01)
    assert.equal(hasSpeechLikeSignal(shout, rate, 50), false)
  })

  it('lets the volume slider reject the same quiet clip', () => {
    const quietTalk = uttered(rate, rate, 280, 0.015)
    assert.equal(hasSpeechLikeSignal(quietTalk, rate, 50), true)
    assert.equal(hasSpeechLikeSignal(quietTalk, rate, 100), false)
  })

  it('rejects a near-silent hold', () => {
    const quiet = new Float32Array(rate)
    for (let i = 0; i < quiet.length; i++) quiet[i] = i % 2 ? 0.003 : -0.003
    const presence = measureSpeechPresence(quiet, rate)
    assert.equal(presence.accepted, false)
    assert.match(formatSpeechPresenceSkip(presence), /skip ambient level=/)
  })

  it('accepts quiet continuous speech the meter shows above the floor', () => {
    // 轻声说话: continuous, low-modulation, no hard pause gaps. The raw recent
    // RMS (what the live meter paints) sits above the floor tick, but the old
    // cv/range bar (0.12 / 1.8) classified it as flat ambient and returned empty.
    const clip = mandarinLike(rate * 1.2, rate, 0.02, 110, 0.003)
    const presence = measureSpeechPresence(clip, rate, 50)
    assert.equal(presence.accepted, true)
    assert.ok(presence.p85 >= speechRmsForPresenceLevel(50), 'level above floor')
  })

  it('still rejects loud flat fan and tones after the relaxed bar', () => {
    assert.equal(hasSpeechLikeSignal(whiteNoise(rate, 0.04), rate), false)
    assert.equal(hasSpeechLikeSignal(sine(rate, rate, 40, 0.25), rate), false)
    assert.equal(hasSpeechLikeSignal(sine(rate, rate, 280, 0.2), rate), false)
  })

  it('round-trips presence through WAV bytes', () => {
    const speech = uttered(rate, rate, 280, 0.28)
    const wav = encodeWavPcmS16le(floatToS16(speech), rate)
    const decoded = pcmFloatFromWavS16le(wav)
    assert.ok(decoded)
    assert.equal(decoded?.sampleRate, rate)
    assert.equal(hasSpeechLikeSignal(decoded?.samples ?? new Float32Array(), rate), true)
  })

  it('round-trips presence through WAV base64', () => {
    const speech = uttered(rate, rate, 280, 0.28)
    const wav = encodeWavPcmS16le(floatToS16(speech), rate)
    const decoded = pcmFloatFromWavBase64(Buffer.from(wav).toString('base64'))
    assert.ok(decoded)
    assert.equal(decoded?.sampleRate, rate)
    assert.equal(hasSpeechLikeSignal(decoded?.samples ?? new Float32Array(), rate), true)
    assert.equal(pcmFloatFromWavBase64(''), null)
    assert.equal(pcmFloatFromWavBase64('%%%'), null)
  })
})
