import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import {
  buildSpeechProvidersView,
  isOfficialSpeechCloudReady,
  parseSpeechProviderKind,
  resolveSpeechProvidersView,
  selectSpeechProvider,
} from './hostSpeechPrefs.ts'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from './ondevice/ids.ts'
import {
  loadSpeechOnDevicePrefs,
  saveSpeechOnDevicePrefs,
} from '../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts'

const STORAGE_KEY = 'pocket.speech.ondevice.v1'
const mem = new Map<string, string>()

const catalogReady = { configured: true, asr: true, tts: true }

beforeEach(() => {
  mem.clear()
  ;(globalThis as { location?: { hostname: string } }).location = {
    hostname: 'localhost',
  }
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
  installChannelSlot(null)
})

describe('hostSpeechPrefs', { concurrency: false }, () => {
  it('parseSpeechProviderKind defaults to asr', () => {
    assert.equal(parseSpeechProviderKind(undefined), 'asr')
    assert.equal(parseSpeechProviderKind('tts'), 'tts')
  })

  it('buildSpeechProvidersView lists cloud plus on-device packs', () => {
    installChannelSlot({ capabilities: { 'ondevice.speech': 'on' } })
    const prefs = {
      speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
    }
    const view = buildSpeechProvidersView('asr', prefs, catalogReady)
    assert.equal(view.kind, 'asr')
    assert.equal(view.selectedId, SPEECH_ASR_CLOUD_ID)
    assert.ok(view.options.some((o) => o.id === SPEECH_ASR_CLOUD_ID))
    assert.ok(view.options.some((o) => o.id === SPEECH_ASR_ONDEVICE_ZH_ID))
    const zh = view.options.find((o) => o.id === SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(zh?.installed, true)
  })

  it('marks cloud tts not ready when catalog lacks tts', () => {
    const prefs = {
      speechAsrPluginId: SPEECH_TTS_CLOUD_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [],
    }
    const view = buildSpeechProvidersView('tts', prefs, {
      configured: true,
      asr: true,
      tts: false,
    })
    const cloud = view.options.find((o) => o.id === SPEECH_TTS_CLOUD_ID)
    assert.equal(cloud?.ready, false)
    assert.ok(cloud?.hint)
  })

  it('resolveSpeechProvidersView uses injected catalog loader', async () => {
    const view = await resolveSpeechProvidersView('asr', {
      loadCatalog: async () => catalogReady,
      refreshNative: () => ({
        speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
        speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
        installedPackIds: [],
      }),
    })
    assert.equal(view.kind, 'asr')
    assert.equal(view.options.find((o) => o.id === SPEECH_ASR_CLOUD_ID)?.ready, false)
  })

  it('selectSpeechProvider switches asr plugin and rejects missing packs', async () => {
    installChannelSlot({ capabilities: { 'ondevice.speech': 'on' } })
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
    })
    const view = await selectSpeechProvider('asr', SPEECH_ASR_ONDEVICE_ZH_ID, {
      sync: async () => undefined,
      loadCatalog: async () => catalogReady,
      refreshNative: () => loadSpeechOnDevicePrefs(),
    })
    assert.equal(view.selectedId, SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(loadSpeechOnDevicePrefs().speechAsrPluginId, SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(loadSpeechOnDevicePrefs().pinLocalAsr, true)
    await assert.rejects(
      () =>
        selectSpeechProvider('tts', SPEECH_TTS_ONDEVICE_XIAOYA_ID, {
          sync: async () => undefined,
          loadCatalog: async () => catalogReady,
        }),
      /Download|下载/,
    )
  })

  it('marks official cloud ready when session and catalog are present, without a gateway', () => {
    assert.equal(
      isOfficialSpeechCloudReady('asr', catalogReady, {
        enabled: true,
        hasSession: true,
      }),
      true,
    )
    assert.equal(
      isOfficialSpeechCloudReady('tts', catalogReady, {
        enabled: true,
        hasSession: true,
      }),
      true,
    )
    assert.equal(
      isOfficialSpeechCloudReady('asr', catalogReady, {
        enabled: true,
        hasSession: false,
      }),
      false,
    )
  })

  it('hides on-device packs and rejects select on the store build', async () => {
    const prev = (globalThis as unknown as { window?: Record<string, unknown> }).window
    ;(globalThis as unknown as { window: Record<string, unknown> }).window = {
      ...(prev ?? {}),
      __sepzokShipping: { capabilities: {} },
      dispatchEvent() {
        return true
      },
    }
    try {
      const prefs = {
        speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
        speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
        installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
      }
      const view = buildSpeechProvidersView('asr', prefs, catalogReady)
      assert.equal(view.selectedId, SPEECH_ASR_CLOUD_ID)
      assert.ok(view.options.every((o) => o.kind === 'cloud'))
      assert.ok(!view.options.some((o) => o.id === SPEECH_ASR_ONDEVICE_ZH_ID))

      saveSpeechOnDevicePrefs({
        speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
        installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
      })
      await assert.rejects(
        () =>
          selectSpeechProvider('asr', SPEECH_ASR_ONDEVICE_ZH_ID, {
            sync: async () => undefined,
            loadCatalog: async () => catalogReady,
            refreshNative: () => loadSpeechOnDevicePrefs(),
          }),
        /Cannot test recognition|当前无法试识别/,
      )
      assert.equal(loadSpeechOnDevicePrefs().speechAsrPluginId, SPEECH_ASR_CLOUD_ID)
    } finally {
      if (prev) {
        ;(globalThis as unknown as { window: typeof prev }).window = prev
      } else {
        delete (globalThis as { window?: unknown }).window
      }
    }
  })

  it('selectSpeechProvider switches tts back to cloud', async () => {
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_TTS_ONDEVICE_XIAOYA_ID],
    })
    const view = await selectSpeechProvider('tts', SPEECH_TTS_CLOUD_ID, {
      sync: async () => undefined,
      loadCatalog: async () => catalogReady,
      refreshNative: () => loadSpeechOnDevicePrefs(),
    })
    assert.equal(view.selectedId, SPEECH_TTS_CLOUD_ID)
    assert.equal(loadSpeechOnDevicePrefs().speechTtsPluginId, SPEECH_TTS_CLOUD_ID)
    assert.equal(loadSpeechOnDevicePrefs().pinLocalTts, false)
  })
})
