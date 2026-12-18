import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  listRegisteredHostPlugins,
  resetHostPluginRuntimeForTests,
} from '../context.ts'
import { registerSpeechOnDevicePlugins } from '../../../../plugins/ondevice-engine-sherpa/web/registerSpeechOnDevice.ts'
import { registerSpeechAsrFacade } from '../../../../plugins/speech-capture/web/registerSpeechAsrFacade.ts'
import { registerSpeechTtsFacade } from '../../../../plugins/speech-synthesis/web/registerSpeechTtsFacade.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('speechIo TTS args', () => {
  it('resolves style beside emotion before invoking synthesis', () => {
    const src = readFileSync(
      join(here, '../../../../plugins/ondevice-engine-sherpa/web/speechInvokePrep.ts'),
      'utf8',
    )
    assert.match(src, /styleArgForTtsInvoke/)
    assert.match(src, /style: styleArgForTtsInvoke\(args.style, pluginId\)/)
  })
})

describe('official speech stays on the cloud path', () => {
  it('keeps on-device recognition in the plugin and cloud recognition in host units', () => {
    const onDevice = readFileSync(
      join(here, '../../../../plugins/ondevice-engine-sherpa/web/registerSpeechOnDevice.ts'),
      'utf8',
    )
    const asrFacade = readFileSync(
      join(here, '../../../../plugins/speech-capture/web/registerSpeechAsrFacade.ts'),
      'utf8',
    )
    const ttsFacade = readFileSync(
      join(here, '../../../../plugins/speech-synthesis/web/registerSpeechTtsFacade.ts'),
      'utf8',
    )
    assert.match(onDevice, /onDeviceRecognizeWav/)
    assert.match(onDevice, /onDeviceSpeak/)
    assert.doesNotMatch(asrFacade, /onDeviceRecognizeWav/)
    assert.doesNotMatch(ttsFacade, /onDeviceSpeak/)
    assert.match(ttsFacade, /registerSpeechSynthesisModulePanels/)
    assert.doesNotMatch(onDevice, /cloudSpeechAsr/)
    assert.doesNotMatch(onDevice, /cloudSpeechTts/)
    assert.doesNotMatch(onDevice, /invokeGatewaySpeechRecognize/)
    assert.doesNotMatch(onDevice, /invokeGatewaySpeechSynthesis/)
    assert.doesNotMatch(onDevice, /ensureGatewayPaired/)
  })
})

describe('registerSpeechFacadePlugins', { concurrency: false }, () => {
  let snapshot: Record<string, unknown> | undefined

  afterEach(() => {
    resetHostPluginRuntimeForTests()
    const g = globalThis as unknown as { window?: Record<string, unknown> }
    if (snapshot) g.window = snapshot
    else delete g.window
    snapshot = undefined
  })

  it('skips on-device speech backends on the store build', () => {
    snapshot = (globalThis as unknown as { window?: Record<string, unknown> })
      .window
    ;(globalThis as unknown as { window: Record<string, unknown> }).window = {
      ...(snapshot ?? {}),
      __sepzokShipping: { capabilities: {} },
      dispatchEvent() {
        return true
      },
    }
    registerSpeechOnDevicePlugins()
    registerSpeechAsrFacade()
    registerSpeechTtsFacade()
    const ids = listRegisteredHostPlugins().map((p) => p.id)
    assert.ok(!ids.includes('speech-asr-ondevice-zh'))
    assert.ok(!ids.includes('speech-tts-ondevice-xiaoya'))
  })

  it('registers on-device speech backends when that capability is on', () => {
    snapshot = (globalThis as unknown as { window?: Record<string, unknown> })
      .window
    ;(globalThis as unknown as { window: Record<string, unknown> }).window = {
      ...(snapshot ?? {}),
      __sepzokShipping: { capabilities: { 'ondevice.speech': 'on' } },
      dispatchEvent() {
        return true
      },
    }
    registerSpeechOnDevicePlugins()
    registerSpeechAsrFacade()
    registerSpeechTtsFacade()
    const ids = listRegisteredHostPlugins().map((p) => p.id)
    assert.ok(ids.includes('speech-asr-ondevice-zh'))
    assert.ok(ids.includes('speech-tts-ondevice-xiaoya'))
    assert.ok(!ids.includes('speech-asr'))
    assert.ok(!ids.includes('speech-tts'))
  })
})
