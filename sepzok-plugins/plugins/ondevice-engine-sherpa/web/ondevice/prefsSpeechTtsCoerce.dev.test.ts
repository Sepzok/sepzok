import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SPEECH_TTS_CLOUD_ID, SPEECH_TTS_SYSTEM_ID } from '../../../../src/lib/speech/ondevice/ids.ts'
import { normalizeSpeechOnDevicePrefs } from './prefs.ts'

describe('speech preferences by available backends', () => {
  const systemOnly = (id: string) => id === SPEECH_TTS_SYSTEM_ID
  it('keeps cloud TTS when the channel index ships every backend', () => {
    const prefs = normalizeSpeechOnDevicePrefs({ speechTtsPluginId: SPEECH_TTS_CLOUD_ID }, () => true)
    assert.equal(prefs.speechTtsPluginId, SPEECH_TTS_CLOUD_ID)
  })

  it('uses system speech only for defaults and unavailable cloud selections', () => {
    for (const raw of [{}, { speechTtsPluginId: SPEECH_TTS_CLOUD_ID }]) {
      assert.equal(normalizeSpeechOnDevicePrefs(raw, systemOnly).speechTtsPluginId, SPEECH_TTS_SYSTEM_ID)
    }
    assert.equal(normalizeSpeechOnDevicePrefs({ speechTtsPluginId: '' }, systemOnly).speechTtsPluginId, '')
  })
})
