import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { installChannelSlot } from '../../capability/query.ts'
import {
  resolveSpeechGatewayPlan,
  speechAsrRouteMode,
  speechGatewayPlanNeedsCloudCredential,
  speechTtsRouteMode,
} from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/routes.ts'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from './ids.ts'
import {
  selectedOnDeviceAsrPackId,
  selectedOnDeviceTtsPackId,
  type SpeechOnDevicePrefs,
} from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts'
import { markFirstRunDone, resetFirstRun } from '../../firstRun/state.ts'

const mem = new Map<string, string>()

function installStorage() {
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
  markFirstRunDone()
}

describe('speech ondevice routes', () => {
  beforeEach(() => {
    installStorage()
    markFirstRunDone()
    installChannelSlot({ capabilities: { 'ondevice.speech': 'on' } })
  })

  afterEach(() => {
    installChannelSlot(null)
  })

  it('uses on-device during first run when those packs are already ready', () => {
    resetFirstRun()
    mem.delete('pocket.firstRun.phase')
    mem.delete('pocket.onboarding.done')
    const prefs: SpeechOnDevicePrefs = {
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID],
    }
    assert.equal(speechAsrRouteMode(prefs), 'ondevice')
    assert.equal(speechTtsRouteMode(prefs), 'ondevice')
    assert.deepEqual(resolveSpeechGatewayPlan(prefs), { kind: 'ondevice' })
    installChannelSlot(null)
    assert.equal(speechAsrRouteMode(prefs), 'cloud')
    assert.equal(speechTtsRouteMode(prefs), 'cloud')
  })

  it('forces cloud during first run when no local pack is ready', () => {
    resetFirstRun()
    mem.delete('pocket.firstRun.phase')
    mem.delete('pocket.onboarding.done')
    const prefs: SpeechOnDevicePrefs = {
      speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [],
    }
    assert.equal(speechAsrRouteMode(prefs), 'cloud')
    assert.equal(speechTtsRouteMode(prefs), 'cloud')
  })

  it('pure cloud when both sides cloud', () => {
    const prefs: SpeechOnDevicePrefs = {
      speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [],
    }
    assert.equal(speechAsrRouteMode(prefs), 'cloud')
    assert.equal(speechTtsRouteMode(prefs), 'cloud')
    assert.deepEqual(resolveSpeechGatewayPlan(prefs), { kind: 'cloud' })
  })

  it('pure ondevice when both ready', () => {
    const prefs: SpeechOnDevicePrefs = {
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID],
    }
    assert.deepEqual(resolveSpeechGatewayPlan(prefs), { kind: 'ondevice' })
  })

  it('hybrid when ASR ondevice ready and TTS cloud', () => {
    const prefs: SpeechOnDevicePrefs = {
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
    }
    assert.deepEqual(resolveSpeechGatewayPlan(prefs), {
      kind: 'hybrid',
      asr: 'ondevice',
      tts: 'cloud',
    })
    assert.equal(speechGatewayPlanNeedsCloudCredential(resolveSpeechGatewayPlan(prefs)), true)
  })

  it('ondevice_missing when selected but pack not installed', () => {
    const prefs: SpeechOnDevicePrefs = {
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [],
    }
    assert.equal(speechAsrRouteMode(prefs), 'ondevice_missing')
    assert.deepEqual(resolveSpeechGatewayPlan(prefs), {
      kind: 'hybrid',
      asr: 'ondevice_missing',
      tts: 'cloud',
    })
    assert.equal(selectedOnDeviceAsrPackId(prefs), '')
  })

  it('selected on-device pack ids only when installed', () => {
    const ready: SpeechOnDevicePrefs = {
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID],
    }
    assert.equal(selectedOnDeviceAsrPackId(ready), SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(selectedOnDeviceTtsPackId(ready), SPEECH_TTS_ONDEVICE_XIAOYA_ID)
    const cloud: SpeechOnDevicePrefs = {
      speechAsrPluginId: SPEECH_ASR_CLOUD_ID,
      speechTtsPluginId: SPEECH_TTS_CLOUD_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
    }
    assert.equal(selectedOnDeviceAsrPackId(cloud), '')
    assert.equal(selectedOnDeviceTtsPackId(cloud), '')
  })
})
