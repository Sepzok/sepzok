import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveWiredSpeechAsrBackendId, resolveWiredSpeechTtsBackendId } from '../capability/slotRouter.ts'
import { canOfferOnDeviceRefusalPath } from '../firstRun/connect.ts'
import { canUseOnDeviceImage } from '../image/ondevice/infer.ts'
import { canUseOnDeviceLlm } from '../llm/ondevice/infer.ts'
import {
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from '../speech/ondevice/ids.ts'
import { canUseOnDeviceSpeechInfer } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/infer.ts'
import { saveSpeechOnDevicePrefs } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts'
import { capabilityOn, onDeviceEnginesOn, playerBootOn } from '../capability/query.ts'
import {
  appUpdateEnabled,
  onDeviceLocalToolsEnabled,
  playerLocalToolsEnabled,
} from './mode.ts'

const mem = new Map<string, string>()
let windowSnapshot: Record<string, unknown> | undefined
let locationSnapshot: unknown

function setWindow(partial: Record<string, unknown>): void {
  const g = globalThis as unknown as { window?: Record<string, unknown> }
  if (windowSnapshot === undefined) windowSnapshot = g.window
  g.window = {
    ...(g.window ?? {}),
    dispatchEvent() {
      return true
    },
    ...partial,
  }
}

function mockNativeRpc(): void {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'appassets.androidplatform.net',
  }
  setWindow({
    __sepzokHostBridgeToken: 't',
    SepzokAndroid: {
      pluginCall() {
        return '{}'
      },
      llmRpc() {
        return '{}'
      },
      imageRpc() {
        return '{}'
      },
    },
  })
}

beforeEach(() => {
  windowSnapshot = undefined
  locationSnapshot = (globalThis as { location?: unknown }).location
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
  const g = globalThis as unknown as {
    window?: Record<string, unknown>
    location?: unknown
  }
  if (windowSnapshot) g.window = windowSnapshot
  else delete g.window
  windowSnapshot = undefined
  if (locationSnapshot !== undefined) g.location = locationSnapshot
  else g.location = { hostname: 'localhost' }
})

describe('store local-tools gate', { concurrency: false }, () => {
  it('keeps on-device infer off on store even when native RPC exists', () => {
    mockNativeRpc()
    setWindow({ __sepzokDistribution: 'store' })
    assert.equal(canUseOnDeviceSpeechInfer(), false)
    assert.equal(canUseOnDeviceLlm(), false)
    assert.equal(canUseOnDeviceImage(), false)
    assert.equal(canOfferOnDeviceRefusalPath(), false)
  })

  it('keeps on-device infer off on the open edition', () => {
    mockNativeRpc()
    setWindow({ __sepzokRegion: 'oss' })
    assert.equal(canUseOnDeviceSpeechInfer(), false)
    assert.equal(canUseOnDeviceLlm(), false)
    assert.equal(canUseOnDeviceImage(), false)
    assert.equal(canOfferOnDeviceRefusalPath(), false)
  })

  it('allows on-device infer when those capabilities are on and native RPC exists', () => {
    mockNativeRpc()
    setWindow({
      __sepzokShipping: {
        capabilities: {
          'ondevice.llm': 'on',
          'ondevice.speech': 'on',
          'ondevice.image': 'on',
        },
      },
    })
    assert.equal(canUseOnDeviceSpeechInfer(), true)
    assert.equal(canUseOnDeviceLlm(), true)
    assert.equal(canUseOnDeviceImage(), true)
    assert.equal(canOfferOnDeviceRefusalPath(), true)
  })

  it('allows on-device infer on the player edition while pack, update, and keyboard stay off', () => {
    mockNativeRpc()
    setWindow({
      __sepzokShipping: {
        capabilities: {
          'player.boot': 'on',
          'ondevice.llm': 'on',
          'ondevice.speech': 'on',
          'ondevice.image': 'on',
        },
      },
    })
    assert.equal(capabilityOn('packApk'), false)
    assert.equal(appUpdateEnabled(), false)
    assert.equal(capabilityOn('composition.input'), false)
    assert.equal(playerBootOn(), true)
    assert.equal(onDeviceEnginesOn() && !playerBootOn(), false)
    assert.equal(playerLocalToolsEnabled(), true)
    assert.equal(canUseOnDeviceSpeechInfer(), true)
    assert.equal(canUseOnDeviceLlm(), true)
    assert.equal(canUseOnDeviceImage(), true)
  })

  it('keeps on-device infer off on the preview edition', () => {
    mockNativeRpc()
    setWindow({ __sepzokDistribution: 'dev', __sepzokRegion: 'cn' })
    assert.equal(onDeviceLocalToolsEnabled(), false)
    assert.equal(canUseOnDeviceLlm(), false)
    assert.equal(canUseOnDeviceSpeechInfer(), false)
    assert.equal(canUseOnDeviceImage(), false)
  })

  it('does not export a combined pack, update, and keyboard switch', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const querySrc = readFileSync(join(here, '../capability/query.ts'), 'utf8')
    const modeSrc = readFileSync(join(here, 'mode.ts'), 'utf8')
    const packSrc = readFileSync(join(here, '../player/packApk.ts'), 'utf8')
    assert.doesNotMatch(querySrc, /function geekLocalToolsEnabled/)
    assert.doesNotMatch(querySrc, /function showOnDeviceModelSettings/)
    assert.doesNotMatch(modeSrc, /geekLocalToolsEnabled/)
    assert.doesNotMatch(modeSrc, /showOnDeviceModelSettings/)
    assert.match(packSrc, /if \(!capabilityOn\('packApk'\)\) return false/)
  })

  it('wires leftover on-device speech prefs to cloud on store', () => {
    setWindow({ __sepzokDistribution: 'store' })
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
      speechTtsPluginId: SPEECH_TTS_ONDEVICE_XIAOYA_ID,
      installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID],
    })
    assert.equal(resolveWiredSpeechAsrBackendId(), 'speech-asr')
    assert.equal(resolveWiredSpeechTtsBackendId(), 'speech-tts')
  })
})
