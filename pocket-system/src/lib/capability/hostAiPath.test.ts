import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from '../speech/ondevice/ids.ts'
import {
  loadSpeechOnDevicePrefs,
  markSpeechPackInstalled,
  saveSpeechOnDevicePrefs,
} from '../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts'
import {
  applyPreferCloudSpeechAfterLogin,
  isChatNetworkReady,
  chatNetworkSettings,
  readHostSpeechAsrPath,
  resolveHostSpeechPath,
  resolveWiredSpeechAsrId,
  shouldOfferHostCapabilitySheet,
} from './hostAiPath.ts'

const mem = new Map<string, string>()

function installStorage(): void {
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
}

describe('resolveHostSpeechPath', () => {
  it('prefers cloud when signed in and not pinned', () => {
    assert.equal(
      resolveHostSpeechPath({
        hasSession: true,
        localTools: true,
        pinLocal: false,
        localReady: true,
        preferOfficial: true,
      }),
      'cloud',
    )
    assert.equal(
      resolveHostSpeechPath({
        hasSession: true,
        localTools: false,
        pinLocal: false,
        localReady: false,
        preferOfficial: true,
      }),
      'cloud',
    )
  })

  it('follows the live prefer-cloud switch when the flag is omitted', () => {
    assert.equal(
      resolveHostSpeechPath({
        hasSession: true,
        localTools: true,
        pinLocal: false,
        localReady: true,
      }),
      'ondevice',
    )
  })

  it('keeps a settings pin on local when the pack is ready', () => {
    assert.equal(
      resolveHostSpeechPath({
        hasSession: true,
        localTools: true,
        pinLocal: true,
        localReady: true,
      }),
      'ondevice',
    )
    assert.equal(
      resolveHostSpeechPath({
        hasSession: true,
        localTools: true,
        pinLocal: true,
        localReady: false,
      }),
      'none',
    )
  })

  it('uses local when signed in if official cloud is not preferred', () => {
    assert.equal(
      resolveHostSpeechPath({
        hasSession: true,
        localTools: true,
        pinLocal: false,
        localReady: true,
        preferOfficial: false,
      }),
      'ondevice',
    )
    assert.notEqual(
      resolveHostSpeechPath({
        hasSession: true,
        localTools: true,
        pinLocal: false,
        localReady: true,
        preferOfficial: false,
      }),
      'cloud',
    )
  })

  it('uses local when signed out and the pack is ready', () => {
    assert.equal(
      resolveHostSpeechPath({
        hasSession: false,
        localTools: true,
        pinLocal: false,
        localReady: true,
      }),
      'ondevice',
    )
    assert.equal(
      resolveHostSpeechPath({
        hasSession: false,
        localTools: true,
        pinLocal: false,
        localReady: false,
      }),
      'none',
    )
    assert.equal(
      resolveHostSpeechPath({
        hasSession: false,
        localTools: false,
        pinLocal: false,
        localReady: true,
      }),
      'none',
    )
    assert.equal(shouldOfferHostCapabilitySheet('none'), true)
    assert.equal(shouldOfferHostCapabilitySheet('cloud'), false)
    assert.equal(shouldOfferHostCapabilitySheet('ondevice'), false)
  })
})

describe('wired speech + login catch-up', { concurrency: false }, () => {
  beforeEach(installStorage)
  afterEach(() => mem.clear())

  it('wires cloud on geek when signed in without a pin', () => {
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
    })
    const prefs = loadSpeechOnDevicePrefs()
    assert.equal(
      readHostSpeechAsrPath(prefs, {
        hasSession: true,
        localTools: true,
        preferOfficial: true,
      }),
      'cloud',
    )
    assert.equal(
      resolveWiredSpeechAsrId(prefs, {
        hasSession: true,
        localTools: true,
        preferOfficial: true,
      }),
      SPEECH_ASR_CLOUD_ID,
    )
    assert.equal(
      resolveWiredSpeechAsrId(prefs, {
        hasSession: true,
        localTools: false,
        preferOfficial: true,
      }),
      SPEECH_ASR_CLOUD_ID,
    )
  })

  it('login rewrites auto-selected packs to cloud and keeps installed ids', () => {
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID],
    })
    const next = applyPreferCloudSpeechAfterLogin(loadSpeechOnDevicePrefs(), true)
    assert.equal(next.speechAsrPluginId, SPEECH_ASR_CLOUD_ID)
    assert.equal(next.speechTtsPluginId, SPEECH_TTS_CLOUD_ID)
    assert.deepEqual(next.installedPackIds, [
      SPEECH_ASR_ONDEVICE_ZH_ID,
      SPEECH_TTS_ONDEVICE_XIAOYA_ID,
    ])
  })

  it('login keeps a settings pin', () => {
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID],
      pinLocalAsr: true,
      pinLocalTts: true,
    })
    const next = applyPreferCloudSpeechAfterLogin()
    assert.equal(next.speechAsrPluginId, SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(next.speechTtsPluginId, SPEECH_TTS_ONDEVICE_XIAOYA_ID)
    assert.equal(next.pinLocalAsr, true)
  })

  it('installing a pack does not select or pin it', () => {
    markSpeechPackInstalled(SPEECH_ASR_ONDEVICE_ZH_ID)
    const prefs = loadSpeechOnDevicePrefs()
    assert.ok(prefs.installedPackIds.includes(SPEECH_ASR_ONDEVICE_ZH_ID))
    assert.equal(prefs.speechAsrPluginId, SPEECH_ASR_CLOUD_ID)
    assert.equal(prefs.pinLocalAsr, false)
  })

  it('login does not rewrite an explicit off slot', () => {
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: '',
      speechTtsPluginId: '',
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
    })
    const next = applyPreferCloudSpeechAfterLogin()
    assert.equal(next.speechAsrPluginId, '')
    assert.equal(next.speechTtsPluginId, '')
    assert.equal(
      resolveWiredSpeechAsrId(next, { hasSession: true, localTools: true }),
      '',
    )
  })
})

describe('mascot network path', () => {
  beforeEach(installStorage)
  afterEach(() => mem.clear())

  it('treats a session as network-ready even when Studio is on-device', () => {
    assert.equal(
      isChatNetworkReady({ aiTransport: 'ondevice' } as never, true, true),
      true,
    )
    assert.equal(
      chatNetworkSettings({ aiTransport: 'ondevice' } as never, true, true)
        .aiTransport,
      'pocket_proxy',
    )
    assert.equal(
      chatNetworkSettings({ aiTransport: 'ondevice' } as never, false).aiTransport,
      'byok',
    )
  })

  it('does not force official cloud when prefer-cloud is off', () => {
    assert.equal(
      isChatNetworkReady({ aiTransport: 'byok' } as never, true, false),
      false,
    )
    assert.equal(
      chatNetworkSettings({ aiTransport: 'ondevice' } as never, true, false)
        .aiTransport,
      'byok',
    )
  })

  it('does not treat installed on-device models as network-ready when prefer-cloud is off', async () => {
    const { markOnDeviceModelInstalled } = await import(
      '../llm/ondevice/prefs.ts'
    )
    const { ONDEVICE_MODEL_QWEN35_08B_ID } = await import(
      '../llm/ondevice/ids.ts'
    )
    markOnDeviceModelInstalled(ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(
      isChatNetworkReady({ aiTransport: 'byok' } as never, true, false),
      false,
    )
    assert.equal(
      isChatNetworkReady({ aiTransport: 'byok' } as never, true, true),
      true,
    )
  })
})
