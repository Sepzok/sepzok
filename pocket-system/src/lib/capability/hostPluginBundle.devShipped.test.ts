import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SPEECH_TTS_CLOUD_ID, SPEECH_TTS_SYSTEM_ID } from '../speech/ondevice/ids.ts'

delete process.env.SEPZOK_HOST_INDEX

describe('speechTtsBackendShipped on full dev index', () => {
  it('reports every TTS backend as shipped when BUNDLED_CHANNEL_PLUGINS is null', async () => {
    const { speechTtsBackendShipped, channelPluginBundled } = await import(
      './hostPluginBundle.ts'
    )
    assert.equal(channelPluginBundled('speech-tts-system'), true)
    assert.equal(speechTtsBackendShipped(SPEECH_TTS_CLOUD_ID), true)
    assert.equal(speechTtsBackendShipped(SPEECH_TTS_SYSTEM_ID), true)
  })
})