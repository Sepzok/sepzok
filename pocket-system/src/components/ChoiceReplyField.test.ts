import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, 'ChoiceReplyField.tsx'), 'utf8')

describe('ChoiceReplyField', () => {
  it('hides the mic when voice is unavailable', () => {
    assert.match(src, /export function choiceReplyShowsMic/)
    assert.match(src, /return voiceAvailable/)
    assert.match(src, /showMic && mode === 'voice'/)
    assert.match(src, /startWavRecording/)
    assert.match(src, /recognizeWav/)
    assert.match(src, /WAV_MAX_SECONDS/)
    assert.doesNotMatch(src, /VoiceFirstComposer/)
  })
})
