import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assembleNativeInvokeEnvelope,
  collectSpeechSynthesisAudio,
  nativeInvokeAsyncUnsupported,
  nativeInvokeUsesAsync,
  nativeSpeechSynthesisUsesStream,
  speechSynthesisInvokeResult,
  TTS_TEXT_MAX_CHARS,
} from './ttsStream.ts'

describe('ttsStream', () => {
  it('uses async invoke for every Android gateway route', () => {
    assert.equal(nativeInvokeUsesAsync('android-bridge'), true)
    assert.equal(nativeInvokeUsesAsync('http'), false)
    assert.equal(nativeInvokeUsesAsync('ios-bridge'), false)
    assert.equal(nativeSpeechSynthesisUsesStream('android-bridge', 'speech_synthesis'), true)
    assert.equal(nativeSpeechSynthesisUsesStream('android-bridge', 'speech_recognize'), false)
    assert.equal(nativeInvokeAsyncUnsupported('未知方法：invokeAsync'), true)
    assert.equal(nativeInvokeAsyncUnsupported('网关服务异常'), false)
  })

  it('reassembles chunked invoke envelopes', () => {
    const env = assembleNativeInvokeEnvelope([
      '{"ok":true,"status":20',
      '0,"body":{"ok":true,"result":{"data":{"text":"hi"}}}}',
    ])
    assert.equal(env.ok, true)
    assert.equal(env.status, 200)
    const body = env.body as { result?: { data?: { text?: string } } }
    assert.equal(body.result?.data?.text, 'hi')
  })

  it('reassembles chunked audio and keeps mime/speaker', () => {
    const out = collectSpeechSynthesisAudio([
      { event: 'delta', audioChunk: 'aaa' },
      { event: 'delta', audioChunk: 'bbb' },
      { event: 'done', mimeType: 'audio/mpeg', speaker: 'zh_female', status: 200 },
    ])
    assert.equal(out.audioBase64, 'aaabbb')
    assert.equal(out.mimeType, 'audio/mpeg')
    assert.equal(out.speaker, 'zh_female')
    const result = speechSynthesisInvokeResult(out)
    const data = result.result?.data as { audioBase64?: string }
    assert.equal(data.audioBase64, 'aaabbb')
  })

  it('throws when the stream has no audio', () => {
    assert.throws(
      () => collectSpeechSynthesisAudio([{ event: 'done', mimeType: 'audio/wav' }]),
      /未返回音频/,
    )
  })

  it('keeps the same long-text cap as cloud TTS', () => {
    assert.equal(TTS_TEXT_MAX_CHARS, 2000)
  })
})
