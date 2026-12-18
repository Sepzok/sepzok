import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_ONDEVICE_EXPRESS_ID,
  SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
  SPEECH_TTS_ONDEVICE_QUALITY_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from './ondevice/ids.ts'
import { saveSpeechOnDevicePrefs } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts'
import {
  buildTtsEmotionsView,
  declareTtsEmotion,
  emotionArgForTtsInvoke,
  listTtsEmotionOptions,
  selectTtsEmotion,
} from './ttsEmotions.ts'

declareTtsEmotion(SPEECH_TTS_CLOUD_ID)

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
})

afterEach(() => {
  mem.clear()
})

describe('ttsEmotions', () => {
  it('reads cloud emotion support from the speech unit', () => {
    const source = readFileSync(new URL('./ttsEmotions.ts', import.meta.url), 'utf8')
    assert.equal(source.includes('SPEECH_TTS_CLOUD_ID'), false)
    assert.equal(listTtsEmotionOptions(SPEECH_TTS_CLOUD_ID).length, 9)
  })

  it('lists Doubao and CosyVoice emotions and persists per plugin', () => {
    saveSpeechOnDevicePrefs({ speechTtsPluginId: SPEECH_TTS_CLOUD_ID })
    assert.equal(listTtsEmotionOptions(SPEECH_TTS_CLOUD_ID).length, 9)
    const picked = selectTtsEmotion('happy')
    assert.equal(picked.selectedId, 'happy')
    assert.equal(emotionArgForTtsInvoke(undefined, SPEECH_TTS_CLOUD_ID), 'happy')
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_INSTRUCT_ID],
    })
    assert.equal(buildTtsEmotionsView().selectedId, '')
    selectTtsEmotion('sad')
    assert.equal(emotionArgForTtsInvoke(undefined, SPEECH_TTS_ONDEVICE_INSTRUCT_ID), 'sad')
    assert.equal(emotionArgForTtsInvoke(undefined, SPEECH_TTS_CLOUD_ID), 'happy')
  })

  it('keeps ZipVoice / Piper / Kokoro emotion lists empty and rejects emotion', () => {
    assert.deepEqual(listTtsEmotionOptions(SPEECH_TTS_ONDEVICE_EXPRESS_ID), [])
    assert.deepEqual(listTtsEmotionOptions(SPEECH_TTS_ONDEVICE_XIAOYA_ID), [])
    assert.deepEqual(listTtsEmotionOptions(SPEECH_TTS_ONDEVICE_XIAOYA_ID), [])
    assert.deepEqual(listTtsEmotionOptions(SPEECH_TTS_ONDEVICE_QUALITY_ID), [])
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_XIAOYA_ID],
    })
    assert.throws(() => selectTtsEmotion('happy'), /情感|emotion/i)
    assert.throws(
      () => emotionArgForTtsInvoke('happy', SPEECH_TTS_ONDEVICE_XIAOYA_ID),
      /情感|emotion/i,
    )
    assert.throws(
      () => emotionArgForTtsInvoke('hype', SPEECH_TTS_CLOUD_ID),
      /情感|emotion/i,
    )
  })
})
