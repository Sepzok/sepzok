import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SPEECH_TTS_ONDEVICE_INSTRUCT_ID } from './ids.ts'
import { getSpeechPack } from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/packs.ts'
import {
  EMOTION_ENGINE_ARCHIVE,
  EMOTION_ENGINE_BYTES,
  EMOTION_ENGINE_PACK_ID,
  EMOTION_ENGINE_SHA256,
  EMOTION_ENGINE_URL,
  formatEmotionEngineMb,
  isEmotionEnginePackId,
} from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/emotionEngine.ts'

describe('emotion read-aloud engine catalog', () => {
  it('reuses the hosted instruct zip and does not invent a second archive', () => {
    const instruct = getSpeechPack(SPEECH_TTS_ONDEVICE_INSTRUCT_ID)
    assert.ok(instruct)
    assert.equal(EMOTION_ENGINE_PACK_ID, 'speech-emotion-engine-ondevice')
    assert.notEqual(EMOTION_ENGINE_PACK_ID, SPEECH_TTS_ONDEVICE_INSTRUCT_ID)
    assert.equal(EMOTION_ENGINE_ARCHIVE, instruct.modelScopeFile)
    assert.equal(EMOTION_ENGINE_BYTES, instruct.bytes)
    assert.equal(EMOTION_ENGINE_SHA256, instruct.sha256)
    assert.equal(EMOTION_ENGINE_URL, '')
    assert.equal(formatEmotionEngineMb(), Math.max(1, Math.round(instruct.bytes / (1024 * 1024))))
  })

  it('treats the engine alias and instruct pack as the same files', () => {
    assert.equal(isEmotionEnginePackId(EMOTION_ENGINE_PACK_ID), true)
    assert.equal(isEmotionEnginePackId(SPEECH_TTS_ONDEVICE_INSTRUCT_ID), true)
    assert.equal(isEmotionEnginePackId('speech-engine-ondevice'), false)
    assert.equal(isEmotionEnginePackId('speech-tts-ondevice-kokoro'), false)
  })
})
