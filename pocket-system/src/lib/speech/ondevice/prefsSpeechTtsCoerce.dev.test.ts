import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SPEECH_TTS_CLOUD_ID } from './ids.ts'

delete process.env.SEPZOK_HOST_INDEX

describe('normalizeSpeechOnDevicePrefs on full dev index', () => {
  it('keeps cloud TTS when the channel index ships every backend', async () => {
    const { normalizeSpeechOnDevicePrefs } = await import('../../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts')
    const prefs = normalizeSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
    })
    assert.equal(prefs.speechTtsPluginId, SPEECH_TTS_CLOUD_ID)
  })
})