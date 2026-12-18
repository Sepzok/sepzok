import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
  SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
} from './ondevice/ids.ts'
import { ttsPackToReleaseOnSwitch } from './instructTts.ts'

describe('ttsPackToReleaseOnSwitch', () => {
  it('unloads CosyVoice when leaving it', () => {
    assert.equal(
      ttsPackToReleaseOnSwitch(SPEECH_TTS_CLOUD_ID, SPEECH_TTS_ONDEVICE_INSTRUCT_ID),
      SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
    )
    assert.equal(
      ttsPackToReleaseOnSwitch(SPEECH_TTS_ONDEVICE_XIAOYA_ID, SPEECH_TTS_ONDEVICE_INSTRUCT_ID),
      SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
    )
  })

  it('unloads everyday TTS when switching to CosyVoice', () => {
    assert.equal(
      ttsPackToReleaseOnSwitch(SPEECH_TTS_ONDEVICE_INSTRUCT_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID),
      SPEECH_TTS_ONDEVICE_XIAOYA_ID,
    )
  })

  it('does nothing when staying, or when nothing is loaded', () => {
    assert.equal(
      ttsPackToReleaseOnSwitch(
        SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
        SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
      ),
      '',
    )
    assert.equal(ttsPackToReleaseOnSwitch(SPEECH_TTS_CLOUD_ID, ''), '')
    assert.equal(
      ttsPackToReleaseOnSwitch(SPEECH_TTS_CLOUD_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID),
      '',
    )
  })
})
