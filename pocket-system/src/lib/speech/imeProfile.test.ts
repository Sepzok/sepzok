import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sanitizeSpeechImeProfile } from './imeProfile.ts'

describe('sanitizeSpeechImeProfile', () => {
  it('clamps labels and strips cloud ASR ids', () => {
    const out = sanitizeSpeechImeProfile({
      title: '  店员\n听写  ',
      holdLabel: '按住点单'.repeat(8),
      readyHint: '按住说话，字会进当前输入框',
      asrPackId: 'speech-asr',
      presenceLevel: 140,
    })
    assert.equal(out.title, '店员 听写')
    assert.equal(out.holdLabel, '按住点单按住点单按住点单按住点单')
    assert.equal(out.readyHint, '按住说话，字会进当前输入框')
    assert.equal(out.asrPackId, '')
    assert.equal(out.presenceLevel, 100)
  })

  it('keeps on-device pack ids', () => {
    const out = sanitizeSpeechImeProfile({
      asrPackId: 'speech-asr-ondevice-zh',
    })
    assert.equal(out.asrPackId, 'speech-asr-ondevice-zh')
  })
})
