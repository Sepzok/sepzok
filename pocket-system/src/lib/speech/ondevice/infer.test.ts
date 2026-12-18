import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  isOnDeviceSpeechPlaybackActive,
  isUnknownSpeechInferMethod,
  OnDeviceSpeechError,
  parseSpeechRuntimeStatus,
  retryWhenEngineBusy,
} from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/infer.ts'

describe('speech ondevice runtime status', () => {
  it('parses installed packs separately from loaded ids', () => {
    const status = parseSpeechRuntimeStatus({
      packs: ['speech-asr-ondevice-zh', 'speech-tts-ondevice-xiaoya'],
      loadedAsrPackId: '',
      loadedTtsPackId: '',
    })
    assert.deepEqual(status.installedPackIds, [
      'speech-asr-ondevice-zh',
      'speech-tts-ondevice-xiaoya',
    ])
    assert.equal(status.loadedAsrPackId, '')
    assert.equal(status.loadedTtsPackId, '')
  })

  it('keeps loaded pack id when a different pack is only downloaded', () => {
    const status = parseSpeechRuntimeStatus({
      packs: ['speech-asr-ondevice-zh', 'speech-asr-ondevice-light'],
      loadedAsrPackId: 'speech-asr-ondevice-zh',
      loadedTtsPackId: 'speech-tts-ondevice-xiaoya',
    })
    assert.equal(status.loadedAsrPackId, 'speech-asr-ondevice-zh')
    assert.equal(status.loadedTtsPackId, 'speech-tts-ondevice-xiaoya')
    assert.equal(status.installedPackIds.includes('speech-asr-ondevice-light'), true)
  })

  it('treats missing loaded fields as unloaded', () => {
    const status = parseSpeechRuntimeStatus({ packs: ['speech-asr-ondevice-zh'] })
    assert.equal(status.loadedAsrPackId, '')
    assert.equal(status.loadedTtsPackId, '')
    assert.equal(status.asrStuck, false)
    assert.equal(status.ttsStuck, false)
    assert.equal(status.asrBusy, false)
    assert.equal(status.ttsBusy, false)
  })

  it('parses stuck and busy flags from native status', () => {
    const status = parseSpeechRuntimeStatus({
      packs: ['speech-tts-ondevice-xiaoya'],
      loadedAsrPackId: '',
      loadedTtsPackId: '',
      ttsStuck: true,
      ttsBusy: false,
    })
    assert.equal(status.ttsStuck, true)
    assert.equal(status.loadedTtsPackId, '')
  })

  it('parses a successful empty packs list as installed none', () => {
    const status = parseSpeechRuntimeStatus({
      packs: [],
      loadedAsrPackId: '',
      loadedTtsPackId: '',
    })
    assert.deepEqual(status.installedPackIds, [])
  })
})

describe('isUnknownSpeechInferMethod', () => {
  it('detects old APKs that lack speakAsync', () => {
    assert.equal(
      isUnknownSpeechInferMethod({
        ok: false,
        body: { error: '未知语音推理方法：speakAsync', code: 'unknown_method' },
      }),
      true,
    )
    assert.equal(
      isUnknownSpeechInferMethod({
        ok: false,
        body: { error: '未知语音推理方法：speakAsync' },
      }),
      true,
    )
  })

  it('does not treat a busy or stuck engine as missing async', () => {
    assert.equal(
      isUnknownSpeechInferMethod({
        ok: false,
        body: { error: '语音朗读正在运行，请稍后再试。', code: 'engine_busy' },
      }),
      false,
    )
    assert.equal(isUnknownSpeechInferMethod({ ok: true, body: {} }), false)
  })
})

describe('isOnDeviceSpeechPlaybackActive', () => {
  it('is unknown off Android', () => {
    assert.equal(isOnDeviceSpeechPlaybackActive(), null)
  })
})

describe('retryWhenEngineBusy', () => {
  it('retries a busy engine then returns', async () => {
    let n = 0
    const result = await retryWhenEngineBusy(async () => {
      n += 1
      if (n < 3) {
        throw new OnDeviceSpeechError('语音朗读正在运行，请稍后再试。', 'engine_busy')
      }
      return 'ok'
    }, [1, 1, 1])
    assert.equal(result, 'ok')
    assert.equal(n, 3)
  })

  it('does not retry other speech errors', async () => {
    let n = 0
    await assert.rejects(
      () =>
        retryWhenEngineBusy(async () => {
          n += 1
          throw new OnDeviceSpeechError('boom', 'empty_audio')
        }, [1]),
      /boom/,
    )
    assert.equal(n, 1)
  })

  it('throwFrom and waitFor keep native detail', () => {
    const src = readFileSync(new URL('../../../../plugins/ondevice-engine-sherpa/web/ondevice/infer.ts', import.meta.url), 'utf8')
    assert.match(src, /parseOnDeviceBridgeError/)
    assert.match(src, /parsed\.detail/)
    assert.doesNotMatch(src, /new OnDeviceSpeechError\(\s*ev\.error/)
  })
})
