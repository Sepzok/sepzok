import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { installSpeechBridge } from './speechBridge.ts'

describe('installSpeechBridge', () => {
  it('exposes host record plus recognize', () => {
    const src = installSpeechBridge()
    assert.match(src, /sepzok-speech-record/)
    assert.match(src, /record:\s*function/)
    assert.match(src, /callRecord\('start'\)/)
    assert.match(src, /callRecord\('snapshot'/)
    assert.match(src, /callRecord\('level'/)
    assert.match(src, /row\.rms/)
    assert.match(src, /listen:\s*function/)
    assert.match(src, /stopWanted/)
    assert.match(src, /stopOnce/)
    assert.match(src, /return \{\s*stop:\s*function/)
    assert.doesNotMatch(
      src,
      /listen:\s*function\s*\(options\)\s*\{\s*var opts = options \|\| \{\};\s*return window\.sepzok\.speech\.record\(\)\.then/,
    )
    assert.match(src, /speech_recognize/)
    assert.match(src, /getProviders/)
    assert.match(src, /selectProvider/)
    assert.match(src, /getSpeakers/)
    assert.match(src, /selectSpeaker/)
    assert.match(src, /getEmotions/)
    assert.match(src, /selectEmotion/)
    assert.match(src, /emotion: opts.emotion/)
    assert.match(src, /style: opts.style/)
    assert.match(src, /speed: opts.speed/)
    assert.match(src, /pin: opts.pin === true/)
    assert.match(src, /prepare:\s*function/)
    assert.match(src, /pin: true/)
    assert.match(src, /onProvidersChange/)
    assert.match(src, /prefs-changed/)
    assert.match(src, /getProviders/)
    assert.match(src, /formatSpeechInvokeError/)
    assert.match(src, /walk\(value\.result\) \|\| walk\(value\.data\) \|\| walk\(value\.body\)/)
    assert.match(src, /formatSpeechInvokeError\(err, 'tts'\)/)
    assert.match(src, /emotion_engine_missing/)
    assert.match(src, /text_too_long/)
    assert.match(src, /speech_synthesis',\s*\{\s*text:/)
    assert.doesNotMatch(src, /speech_synthesis',\s*\{\s*body:\s*\{\s*text/)
    assert.match(src, /requestHostPermission/)
    assert.match(src, /group !== 'microphone'/)
  })
})
