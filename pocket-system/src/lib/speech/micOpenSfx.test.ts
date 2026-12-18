import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  MIC_OPEN_BEEP_WAV,
  beginAutoSpeechScene,
  consumeSkipNextMicOpenSfx,
  endAutoSpeechScene,
  playFirstAutoSpeechCue,
  playMicOpenSfx,
  primeMicOpenSfx,
  resetMicOpenSfxForTests,
} from './micOpenSfx.ts'

afterEach(() => {
  resetMicOpenSfxForTests()
  delete (globalThis as { window?: unknown }).window
  delete (globalThis as { Audio?: unknown }).Audio
})

function installRunningAudio() {
  let osc = 0
  const dest = {}
  const fake = {
    currentTime: 1,
    state: 'running',
    destination: dest,
    resume: () => Promise.resolve(),
    createOscillator() {
      osc += 1
      return {
        type: 'sine',
        frequency: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {
          return this
        },
        start() {},
        stop() {},
      }
    },
    createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {
          return this
        },
      }
    },
  }
  ;(globalThis as { window: unknown }).window = {
    AudioContext: function AudioContext() {
      return fake
    },
  }
  return {
    fake,
    oscCount: () => osc,
  }
}

describe('micOpenSfx', () => {
  it('is a no-op without AudioContext or Audio', () => {
    assert.equal(playMicOpenSfx(), false)
    primeMicOpenSfx()
  })

  it('starts two tones on a running AudioContext', () => {
    const audio = installRunningAudio()
    assert.equal(playMicOpenSfx(), true)
    assert.equal(audio.oscCount(), 2)
  })

  it('encodes a playable WAV fallback', () => {
    assert.ok(MIC_OPEN_BEEP_WAV.startsWith('data:audio/wav;base64,'))
    const raw = Buffer.from(MIC_OPEN_BEEP_WAV.split(',')[1] ?? '', 'base64')
    assert.equal(raw.subarray(0, 4).toString('ascii'), 'RIFF')
    assert.equal(raw.subarray(8, 12).toString('ascii'), 'WAVE')
  })

  it('cues only the first auto-open in a scene', () => {
    installRunningAudio()
    beginAutoSpeechScene('studio.composer')
    assert.equal(playFirstAutoSpeechCue('studio.composer'), true)
    assert.equal(consumeSkipNextMicOpenSfx(), true)
    assert.equal(playFirstAutoSpeechCue('studio.composer'), false)
    assert.equal(consumeSkipNextMicOpenSfx(), false)
  })

  it('cues again after leaving and re-entering the scene', () => {
    installRunningAudio()
    beginAutoSpeechScene('app:listen')
    assert.equal(playFirstAutoSpeechCue('app:listen'), true)
    consumeSkipNextMicOpenSfx()
    endAutoSpeechScene('app:listen')
    beginAutoSpeechScene('app:listen')
    assert.equal(playFirstAutoSpeechCue('app:listen'), true)
  })

  it('cues a different scene independently', () => {
    installRunningAudio()
    beginAutoSpeechScene('studio.composer')
    assert.equal(playFirstAutoSpeechCue('studio.composer'), true)
    consumeSkipNextMicOpenSfx()
    beginAutoSpeechScene('library.assistant')
    assert.equal(playFirstAutoSpeechCue('library.assistant'), true)
    consumeSkipNextMicOpenSfx()
    assert.equal(playFirstAutoSpeechCue('studio.composer'), false)
  })

  it('does not skip the after-open chime when AudioContext is still suspended', () => {
    const fake = {
      currentTime: 1,
      state: 'suspended',
      destination: {},
      resume: () => Promise.resolve(),
      createOscillator() {
        return {
          type: 'sine',
          frequency: {
            setValueAtTime() {},
            exponentialRampToValueAtTime() {},
          },
          connect() {
            return this
          },
          start() {},
          stop() {},
        }
      },
      createGain() {
        return {
          gain: {
            value: 1,
            setValueAtTime() {},
            exponentialRampToValueAtTime() {},
          },
          connect() {
            return this
          },
        }
      },
    }
    ;(globalThis as { window: unknown }).window = {
      AudioContext: function AudioContext() {
        return fake
      },
    }
    beginAutoSpeechScene('studio.composer')
    playFirstAutoSpeechCue('studio.composer')
    assert.equal(consumeSkipNextMicOpenSfx(), false)
  })

  it('does not cue without a scene key', () => {
    installRunningAudio()
    assert.equal(playFirstAutoSpeechCue(), false)
    assert.equal(playFirstAutoSpeechCue('   '), false)
  })

  it('wires VoiceFirstComposer hold-to-talk to the mic-open cue', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const voice = readFileSync(
      join(here, '../../components/VoiceFirstComposer.tsx'),
      'utf8',
    )
    assert.match(voice, /primeMicOpenSfx\(\)/)
    assert.doesNotMatch(voice, /playFirstAutoSpeechCue/)
    assert.doesNotMatch(voice, /startAutoLatched/)
    assert.match(voice, /beginAutoSpeechScene\(copyPrefix\)/)
    assert.match(voice, /endAutoSpeechScene\(copyPrefix\)/)
  })
})
