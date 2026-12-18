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
import {
  loadSpeechOnDevicePrefs,
  saveSpeechOnDevicePrefs,
} from '../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts'
import {
  KOKORO_V11_NAMES,
  buildTtsSpeakersView,
  declareCloudTtsSpeakers,
  defaultTtsSpeakerId,
  findTtsSpeakerOption,
  selectTtsSpeaker,
  speakerArgForTtsInvoke,
} from './ttsSpeakers.ts'

declareCloudTtsSpeakers(SPEECH_TTS_CLOUD_ID)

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

describe('ttsSpeakers', () => {
  it('reads cloud speakers from the speech unit', () => {
    const source = readFileSync(new URL('./ttsSpeakers.ts', import.meta.url), 'utf8')
    assert.equal(source.includes('SPEECH_TTS_CLOUD_ID'), false)
  })

  it('lists Piper Xiaoya as a single voice', () => {
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_XIAOYA_ID],
    })
    const view = buildTtsSpeakersView()
    assert.equal(view.pluginId, SPEECH_TTS_ONDEVICE_XIAOYA_ID)
    assert.equal(view.options.length, 1)
    assert.equal(view.options[0].id, 'xiaoya')
    assert.equal(view.selectedId, 'xiaoya')
    assert.equal(speakerArgForTtsInvoke(undefined, SPEECH_TTS_ONDEVICE_XIAOYA_ID), '0')
  })

  it('lists 103 Kokoro voices and defaults to zf_001', () => {
    assert.equal(KOKORO_V11_NAMES.length, 103)
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_QUALITY_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_QUALITY_ID],
    })
    const view = buildTtsSpeakersView()
    assert.equal(view.options.length, 103)
    assert.equal(defaultTtsSpeakerId(SPEECH_TTS_ONDEVICE_QUALITY_ID), 'zf_001')
    assert.equal(view.selectedId, 'zf_001')
    assert.equal(findTtsSpeakerOption(SPEECH_TTS_ONDEVICE_QUALITY_ID, '3')?.id, 'zf_001')
    assert.equal(speakerArgForTtsInvoke('zf_001', SPEECH_TTS_ONDEVICE_QUALITY_ID), '3')
    assert.ok(view.groups.some((g) => g.id === 'zh-female'))
    assert.ok(view.groups.some((g) => g.id === 'zh-male'))
    assert.ok(view.groups.some((g) => g.id === 'en'))
  })

  it('selectTtsSpeaker persists per plugin and rejects unknown ids', () => {
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_QUALITY_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_QUALITY_ID],
    })
    const view = selectTtsSpeaker('zm_009')
    assert.equal(view.selectedId, 'zm_009')
    assert.equal(
      loadSpeechOnDevicePrefs().speechTtsSpeakerByPlugin?.[SPEECH_TTS_ONDEVICE_QUALITY_ID],
      'zm_009',
    )
    assert.equal(speakerArgForTtsInvoke(undefined, SPEECH_TTS_ONDEVICE_QUALITY_ID), '58')
    assert.throws(() => selectTtsSpeaker('not-a-voice'), /音色|voice/i)
    assert.throws(
      () => speakerArgForTtsInvoke('not-a-voice', SPEECH_TTS_ONDEVICE_QUALITY_ID),
      /音色|voice/i,
    )
  })

  it('uses cloud catalog speakers and defaultSpeaker', () => {
    saveSpeechOnDevicePrefs({ speechTtsPluginId: SPEECH_TTS_CLOUD_ID })
    const catalog = {
      configured: true,
      tts: true,
      asr: true,
      defaultSpeaker: 'zh_female_a',
      speakers: [
        { id: 'zh_female_a', label: 'A' },
        { id: 'zh_male_b', label: 'B' },
      ],
    }
    const view = buildTtsSpeakersView(undefined, catalog)
    assert.equal(view.options.length, 2)
    assert.equal(view.selectedId, 'zh_female_a')
    assert.equal(speakerArgForTtsInvoke(undefined, SPEECH_TTS_CLOUD_ID, catalog), 'zh_female_a')
    const picked = selectTtsSpeaker('zh_male_b', { catalog })
    assert.equal(picked.selectedId, 'zh_male_b')
    assert.equal(speakerArgForTtsInvoke(undefined, SPEECH_TTS_CLOUD_ID, catalog), 'zh_male_b')
    assert.equal(speakerArgForTtsInvoke(undefined, SPEECH_TTS_CLOUD_ID), 'zh_male_b')
  })

  it('keeps speaker choice when switching plugins', () => {
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_QUALITY_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_QUALITY_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID],
      speechTtsSpeakerByPlugin: {
        [SPEECH_TTS_ONDEVICE_QUALITY_ID]: 'af_maple',
        [SPEECH_TTS_ONDEVICE_XIAOYA_ID]: 'xiaoya',
      },
    })
    assert.equal(
      buildTtsSpeakersView().selectedId,
      'af_maple',
    )
    saveSpeechOnDevicePrefs({ speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID })
    assert.equal(buildTtsSpeakersView().selectedId, 'xiaoya')
    assert.equal(speakerArgForTtsInvoke('af_maple', SPEECH_TTS_ONDEVICE_QUALITY_ID), '0')
  })

  it('lists ZipVoice and CosyVoice built-in voices without celebrity names', () => {
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_EXPRESS_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_EXPRESS_ID],
    })
    const express = buildTtsSpeakersView()
    assert.equal(express.options.length, 3)
    assert.deepEqual(express.options.map((o) => o.id), ['news-female', 'news-female-2', 'prompt'])
    assert.ok(!JSON.stringify(express).includes('雷'))
    assert.equal(speakerArgForTtsInvoke(undefined, SPEECH_TTS_ONDEVICE_EXPRESS_ID), 'news-female')
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_INSTRUCT_ID],
    })
    const instruct = buildTtsSpeakersView()
    assert.equal(instruct.options[0].id, 'builtin')
    assert.equal(speakerArgForTtsInvoke(undefined, SPEECH_TTS_ONDEVICE_INSTRUCT_ID), 'builtin')
  })
})
