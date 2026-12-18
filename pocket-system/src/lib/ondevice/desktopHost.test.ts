import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  desktopNativeEventName,
  isDesktopOnDeviceReady,
  probeDesktopOnDeviceHost,
  resetDesktopOnDeviceHostForTests,
} from './desktopHost.ts'

const here = dirname(fileURLToPath(import.meta.url))
const TOKENIZER_PACK_ID = /tokenizer: \{\s*id: '([^']+)'/.exec(
  readFileSync(join(here, '../../../plugins/ondevice-engine-laya/web/engine.ts'), 'utf8'),
)![1]!
const MULTILINGUAL_PACK_ID = (
  JSON.parse(readFileSync(join(here, '../../../plugins/ondevice-engine-laya/laya-packs.json'), 'utf8')) as {
    packs: { id: string }[]
  }
).packs[0]!.id

afterEach(() => {
  resetDesktopOnDeviceHostForTests()
})

describe('desktop on-device host wiring', () => {
  it('stays off without a probe', () => {
    assert.equal(isDesktopOnDeviceReady(), false)
  })

  it('keeps SLM on the desktop host and speech on browser WASM', () => {
    const inferSpeech = readFileSync(
      join(here, '../../../plugins/ondevice-engine-sherpa/web/ondevice/infer.ts'),
      'utf8',
    )
    const inferLlm = readFileSync(join(here, '../llm/ondevice/infer.ts'), 'utf8')
    const runtime = readFileSync(join(here, '../capability/contributedPackRuntime.ts'), 'utf8')
    const engine = readFileSync(
      join(here, '../../../plugins/ondevice-engine-laya/web/engine.ts'),
      'utf8',
    )
    const host = readFileSync(join(here, 'desktopHost.ts'), 'utf8')
    assert.match(inferSpeech, /canUseBrowserSpeechInfer/)
    assert.match(inferSpeech, /browserSpeechInferRpc/)
    assert.doesNotMatch(inferSpeech, /desktopSpeechInferRpc/)
    assert.doesNotMatch(inferSpeech, /isDesktopOnDeviceReady/)
    assert.match(inferLlm, /isDesktopOnDeviceReady/)
    assert.match(inferLlm, /desktopLlmRpc/)
    assert.match(runtime, /isDesktopOnDeviceReady/)
    assert.match(runtime, /desktopEngineRpc/)
    assert.match(engine, /\/__sepzok\/decisionRpc/)
    assert.doesNotMatch(host, /\/__sepzok\/speechInferRpc/)
    assert.match(host, /\/__sepzok\/llmRpc/)
    assert.match(host, /desktopEngineRpc/)
    assert.doesNotMatch(host, /\/__sepzok\/decisionRpc/)
    assert.doesNotMatch(host, /zaoget-llm-b9222-arm64/)
    assert.doesNotMatch(host, /libsepzok_llm\.so/)
  })

  it('keeps native RPC ahead of the desktop host', () => {
    const inferSpeech = readFileSync(
      join(here, '../../../plugins/ondevice-engine-sherpa/web/ondevice/infer.ts'),
      'utf8',
    )
    const inferLlm = readFileSync(join(here, '../llm/ondevice/infer.ts'), 'utf8')
    const runtime = readFileSync(join(here, '../capability/contributedPackRuntime.ts'), 'utf8')
    const speechCall = inferSpeech.slice(inferSpeech.indexOf('export function callLocalSpeechInferRpc'))
    const llmCall = inferLlm.slice(inferLlm.indexOf('function callLocalLlmRpc'))
    const contributedCall = runtime.slice(runtime.indexOf('function callRpc'))
    // Speech: Android JNI before WASM; iOS stub must not win (prefersNativeSpeechInfer).
    assert.ok(
      speechCall.indexOf('prefersNativeSpeechInfer()') <
        speechCall.indexOf('browserSpeechInferRpc'),
    )
    assert.ok(
      llmCall.indexOf("hasNativeHostRpc('llmRpc')") < llmCall.indexOf('desktopLlmRpc'),
    )
    assert.ok(
      contributedCall.indexOf('hasNativeHostRpc') < contributedCall.indexOf('desktopEngineRpc'),
    )
  })

  it('routes desktop events from the model catalogs', () => {
    assert.equal(desktopNativeEventName({ packId: 'qwen35-08b' }), 'sepzok-llm-ondevice-native')
    assert.equal(desktopNativeEventName({ packId: 'smollm-135m' }), 'sepzok-llm-ondevice-native')
    assert.equal(desktopNativeEventName({ packId: 'needle2' }), 'sepzok-llm-ondevice-native')
    assert.equal(
      desktopNativeEventName({ packId: 'llm-engine-ondevice' }),
      'sepzok-llm-ondevice-native',
    )
    assert.equal(desktopNativeEventName({ event: 'token' }), 'sepzok-llm-ondevice-native')
    assert.equal(desktopNativeEventName({ modelId: 'user-slot-abcd1234' }), 'sepzok-llm-ondevice-native')
    assert.equal(
      desktopNativeEventName({ packId: MULTILINGUAL_PACK_ID }),
      'sepzok-decision-ondevice-native',
    )
    assert.equal(
      desktopNativeEventName({ packId: TOKENIZER_PACK_ID }),
      'sepzok-decision-ondevice-native',
    )
    assert.equal(
      desktopNativeEventName({ packId: 'speech-asr-ondevice-zh' }),
      'sepzok-speech-ondevice-native',
    )
    assert.doesNotMatch(readFileSync(join(here, 'desktopHost.ts'), 'utf8'), /startsWith\('qwen/)
    assert.doesNotMatch(readFileSync(join(here, 'desktopHost.ts'), 'utf8'), /startsWith\('decision/)
  })

  it('probe stays false when there is no window location', async () => {
    assert.equal(await probeDesktopOnDeviceHost(), false)
    assert.equal(isDesktopOnDeviceReady(), false)
  })
})
