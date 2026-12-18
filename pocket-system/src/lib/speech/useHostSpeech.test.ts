import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveVoiceAvailable } from './voiceComposer.ts'

describe('useHostSpeech routing (pure)', () => {
  it('on-device ASR ready does not need cloud catalog', () => {
    assert.equal(
      resolveVoiceAvailable({
        catalog: { configured: false, tts: false, asr: false },
        ondeviceAsrReady: true,
      }),
      true,
    )
  })

  it('cloud catalog alone when not on-device', () => {
    assert.equal(
      resolveVoiceAvailable({
        catalog: { configured: true, tts: true, asr: true },
        ondeviceAsrReady: false,
      }),
      true,
    )
    assert.equal(
      resolveVoiceAvailable({
        catalog: { configured: false, tts: false, asr: false },
        ondeviceAsrReady: false,
      }),
      false,
    )
  })
})
