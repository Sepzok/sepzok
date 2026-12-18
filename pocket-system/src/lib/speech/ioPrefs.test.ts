import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  LEGACY_BUBBLE_SPEAK_KEY,
  SPEECH_IO_PREF_KEY,
  isSpeechIoAsked,
  loadSpeechIoPrefs,
  saveSpeechIoPrefs,
  settleSpeechIoFirstRun,
  shouldAskAutoMicConsent,
  shouldAutoOpenMic,
} from './ioPrefs.ts'

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
})

afterEach(() => {
  mem.clear()
})

describe('speech io prefs', () => {
  it('defaults to text-field input, playback off, never auto-opens the mic', () => {
    const prefs = loadSpeechIoPrefs()
    assert.equal(prefs.preferVoiceInput, false)
    assert.equal(prefs.preferVoicePlayback, false)
    assert.equal(prefs.autoMicConsent, 'unset')
    assert.equal(prefs.ioAsked, false)
    assert.equal(prefs.asrPresenceLevel, 50)
    assert.equal(prefs.asrPresenceCeil, 88)
    assert.equal(isSpeechIoAsked(), false)
    assert.equal(shouldAskAutoMicConsent(prefs), false)
    assert.equal(shouldAutoOpenMic(prefs, true), false)
  })

  it('settles first-run voice as input + playback', () => {
    const prefs = settleSpeechIoFirstRun('voice')
    assert.equal(prefs.ioAsked, true)
    assert.equal(prefs.preferVoiceInput, true)
    assert.equal(prefs.preferVoicePlayback, true)
    assert.equal(isSpeechIoAsked(), true)
  })

  it('settles first-run text as both off', () => {
    const prefs = settleSpeechIoFirstRun('text')
    assert.equal(prefs.preferVoiceInput, false)
    assert.equal(prefs.preferVoicePlayback, false)
    assert.equal(shouldAskAutoMicConsent(prefs), false)
    assert.equal(shouldAutoOpenMic(prefs, true), false)
  })

  it('never auto-opens even after a leftover allow consent', () => {
    const prefs = saveSpeechIoPrefs({
      preferVoiceInput: true,
      autoMicConsent: 'allow',
    })
    assert.equal(shouldAskAutoMicConsent(prefs), false)
    assert.equal(shouldAutoOpenMic(prefs, true), false)
    assert.equal(shouldAutoOpenMic(prefs, false), false)
    const denied = saveSpeechIoPrefs({ autoMicConsent: 'deny' })
    assert.equal(shouldAutoOpenMic(denied, true), false)
  })

  it('saveSpeechIoPrefs does not throw when storage rejects', () => {
    ;(globalThis as { localStorage?: Storage }).localStorage = {
      get length() {
        return 0
      },
      clear() {},
      getItem() {
        return null
      },
      setItem() {
        throw new Error('quota')
      },
      removeItem() {},
      key() {
        return null
      },
    } as Storage
    assert.doesNotThrow(() => saveSpeechIoPrefs({ preferVoiceInput: false }))
  })

  it('clamps the recording-volume slider', () => {
    const saved = saveSpeechIoPrefs({ asrPresenceLevel: 140 })
    assert.equal(saved.asrPresenceLevel, 100)
    const low = saveSpeechIoPrefs({ asrPresenceLevel: -8 })
    assert.equal(low.asrPresenceLevel, 0)
    mem.set(SPEECH_IO_PREF_KEY, JSON.stringify({ asrPresenceLevel: 'x' }))
    assert.equal(loadSpeechIoPrefs().asrPresenceLevel, 50)
    assert.equal(loadSpeechIoPrefs().asrPresenceCeil, 88)
    const band = saveSpeechIoPrefs({ asrPresenceLevel: 90, asrPresenceCeil: 20 })
    assert.ok(band.asrPresenceCeil - band.asrPresenceLevel >= 8)
  })

  it('migrates legacy bubble speak into playback and drops the old key', () => {
    mem.set(LEGACY_BUBBLE_SPEAK_KEY, '1')
    const prefs = loadSpeechIoPrefs()
    assert.equal(prefs.preferVoicePlayback, true)
    const stored = JSON.parse(mem.get(SPEECH_IO_PREF_KEY) || '{}') as {
      preferVoicePlayback?: boolean
    }
    assert.equal(stored.preferVoicePlayback, true)
    assert.equal(mem.has(LEGACY_BUBBLE_SPEAK_KEY), false)
  })
})
