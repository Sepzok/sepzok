import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { playHostTts, stopHostTts } from '../../../plugins/speech-synthesis/web/playHostTts.ts'

afterEach(() => {
  stopHostTts()
})

describe('playHostTts spoken backend', () => {
  it('accepts synthesis that already spoke through system TTS', async () => {
    let calls = 0
    const result = await playHostTts('你好', {
      synthesize: async () => {
        calls += 1
        return { audioBase64: '', mimeType: 'audio/wav', spoken: true }
      },
    })
    assert.equal(calls, 1)
    assert.equal(result.ok, true)
  })
})