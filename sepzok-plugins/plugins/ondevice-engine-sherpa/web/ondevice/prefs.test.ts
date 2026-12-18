import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
  SPEECH_TTS_ONDEVICE_QUALITY_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from '../../../../src/lib/speech/ondevice/ids.ts'
import {
  loadSpeechOnDevicePrefs,
  markSpeechPackInstalled,
  normalizeSpeechOnDevicePrefs,
  reconcileSpeechPacksFromNative,
  saveSpeechOnDevicePrefs,
} from './prefs.ts'

const STORAGE_KEY = 'pocket.speech.ondevice.v1'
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

describe('speech ondevice prefs reconcile', () => {
  it('migrates retired Huayan selection to 小雅 and drops the old pack id', () => {
    const next = normalizeSpeechOnDevicePrefs({
      speechTtsPluginId: 'speech-tts-ondevice-fast',
      installedPackIds: ['speech-tts-ondevice-fast', SPEECH_ASR_ONDEVICE_ZH_ID],
    })
    assert.equal(next.speechTtsPluginId, SPEECH_TTS_ONDEVICE_XIAOYA_ID)
    assert.deepEqual(next.installedPackIds, [SPEECH_ASR_ONDEVICE_ZH_ID])
  })

  it('keeps installed packs when native list is empty unless allowEmpty', () => {
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_QUALITY_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_TTS_ONDEVICE_QUALITY_ID],
    })
    const kept = reconcileSpeechPacksFromNative([])
    assert.deepEqual(kept.installedPackIds, [
      SPEECH_ASR_ONDEVICE_ZH_ID,
      SPEECH_TTS_ONDEVICE_QUALITY_ID,
    ])
    assert.equal(kept.speechAsrPluginId, SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(kept.speechTtsPluginId, SPEECH_TTS_ONDEVICE_QUALITY_ID)

    const next = reconcileSpeechPacksFromNative([], { allowEmpty: true })
    assert.deepEqual(next.installedPackIds, [])
    assert.equal(next.speechAsrPluginId, '')
    assert.equal(next.speechTtsPluginId, '')
    assert.deepEqual(loadSpeechOnDevicePrefs().installedPackIds, [])
  })

  it('does not write storage when reconcile matches current prefs', () => {
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
    })
    let writes = 0
    const store = (globalThis as { localStorage: Storage }).localStorage
    const orig = store.setItem.bind(store)
    store.setItem = (key: string, value: string) => {
      writes += 1
      orig(key, value)
    }
    try {
      reconcileSpeechPacksFromNative([SPEECH_ASR_ONDEVICE_ZH_ID])
      assert.equal(writes, 0)
    } finally {
      store.setItem = orig
    }
  })

  it('keeps still-installed selection and drops only missing packs', () => {
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_QUALITY_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_TTS_ONDEVICE_QUALITY_ID],
    })
    const next = reconcileSpeechPacksFromNative([SPEECH_TTS_ONDEVICE_QUALITY_ID])
    assert.deepEqual(next.installedPackIds, [SPEECH_TTS_ONDEVICE_QUALITY_ID])
    assert.equal(next.speechAsrPluginId, '')
    assert.equal(next.speechTtsPluginId, SPEECH_TTS_ONDEVICE_QUALITY_ID)
  })

  it('keeps an explicit empty speech slot off', () => {
    const next = saveSpeechOnDevicePrefs({
      speechAsrPluginId: '',
      speechTtsPluginId: '',
    })
    assert.equal(next.speechAsrPluginId, '')
    assert.equal(next.speechTtsPluginId, '')
    assert.equal(loadSpeechOnDevicePrefs().speechTtsPluginId, '')
  })

  it('installs a pack without selecting it', () => {
    const next = markSpeechPackInstalled(SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.ok(next.installedPackIds.includes(SPEECH_ASR_ONDEVICE_ZH_ID))
    assert.equal(next.speechAsrPluginId, SPEECH_ASR_CLOUD_ID)
    assert.equal(next.pinLocalAsr, false)
  })

  it('can mark the emotion engine files installed without selecting them as TTS', () => {
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_QUALITY_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_QUALITY_ID],
    })
    const next = markSpeechPackInstalled(SPEECH_TTS_ONDEVICE_INSTRUCT_ID, { select: false })
    assert.ok(next.installedPackIds.includes(SPEECH_TTS_ONDEVICE_INSTRUCT_ID))
    assert.equal(next.speechTtsPluginId, SPEECH_TTS_ONDEVICE_QUALITY_ID)
  })
})
