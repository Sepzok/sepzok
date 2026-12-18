import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  canUseBrowserSpeechInfer,
  prefersNativeSpeechInfer,
} from './browserCapable.ts'
import { ondeviceEngineByModality } from '../../capability/ondeviceEngines.generated.ts'
import { browserSpeechInferRpc } from './browserHost.ts'
import { callSpeechInferRpc, canUseOnDeviceSpeechInfer } from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/infer.ts'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '../../../..')

describe('browser speech infer gate', () => {
  it('stays off in Node without Worker + IndexedDB', () => {
    assert.equal(canUseBrowserSpeechInfer(), false)
    assert.equal(canUseOnDeviceSpeechInfer(), false)
    assert.equal(prefersNativeSpeechInfer(), false)
  })

  it('returns a hard 501 instead of cloud or Node CLI', () => {
    const env = browserSpeechInferRpc('recognize', {
      packId: 'speech-asr-ondevice-zh',
      audioBase64: 'AA==',
    })
    assert.equal(env.ok, false)
    assert.equal(env.status, 501)
    assert.doesNotMatch(JSON.stringify(env), /cloud|desktopSpeechInferRpc|sherpa-onnx-offline/)
    const routed = callSpeechInferRpc('speak', {
      packId: 'speech-tts-ondevice-xiaoya',
      text: '你好',
    })
    assert.equal(routed.ok, false)
    assert.equal(routed.status, 501)
  })

  it('never falls back to the desktop Node speech host', () => {
    const infer = readFileSync(join(here, '../../../../plugins/ondevice-engine-sherpa/web/ondevice/infer.ts'), 'utf8')
    const host = readFileSync(join(here, 'browserHost.ts'), 'utf8')
    assert.doesNotMatch(infer, /desktopSpeechInferRpc/)
    assert.doesNotMatch(infer, /isDesktopOnDeviceReady/)
    assert.match(infer, /browserSpeechInferRpc/)
    assert.match(infer, /prefersNativeSpeechInfer/)
    assert.match(host, /unsupported_on_browser/)
    assert.match(host, /use_async/)
  })

  it('routes native infer only on Android shell', () => {
    const capable = readFileSync(join(here, 'browserCapable.ts'), 'utf8')
    const infer = readFileSync(join(here, '../../../../plugins/ondevice-engine-sherpa/web/ondevice/infer.ts'), 'utf8')
    assert.match(capable, /isAndroidShell\(\)/)
    assert.match(capable, /prefersNativeSpeechInfer/)
    assert.doesNotMatch(
      capable,
      /hasNativeHostRpc\('speechInferRpc'\)\s*return false/,
    )
    const call = infer.slice(infer.indexOf('export function callLocalSpeechInferRpc'))
    assert.ok(
      call.indexOf('prefersNativeSpeechInfer()') < call.indexOf('browserSpeechInferRpc'),
    )
    assert.doesNotMatch(call, /if \(hasNativeHostRpc\('speechInferRpc'\)\)/)
    const admin = infer.slice(infer.indexOf('export function callSpeechInferRpc'))
    assert.match(admin, /return callLocalSpeechInferRpc\(method, body\)/)
  })

  it('uses blob Worker glue (custom-scheme safe) and prefers local WASM engine', () => {
    const host = readFileSync(join(here, 'browserHost.ts'), 'utf8')
    assert.match(host, /createObjectURL/)
    assert.match(host, /replace\(\/importScripts/)
    assert.match(host, /workerCreate/)
    assert.match(host, /SPEECH_ENGINE_WASM_LOCAL_URL,\s*SPEECH_ENGINE_WASM_URL/)
    assert.match(host, /wasmGlue/)
    assert.ok(
      ondeviceEngineByModality('speech').wasmGlue.includes('sepzok-speech-worker.js'),
    )
    assert.doesNotMatch(host, /new Worker\(WORKER_URL\)/)
    assert.doesNotMatch(host, /new Worker\(['"]\/sherpa-onnx\//)
  })

  it('ships sepzok-speech-worker.js next to zaoget twin in public/', () => {
    const sepzok = join(repoRoot, 'public/sherpa-onnx/sepzok-speech-worker.js')
    const zaoget = join(repoRoot, 'public/sherpa-onnx/zaoget-speech-worker.js')
    assert.equal(existsSync(sepzok), true)
    assert.equal(existsSync(zaoget), true)
    assert.equal(readFileSync(sepzok, 'utf8'), readFileSync(zaoget, 'utf8'))
  })

  it('does not treat an unhydrated IndexedDB snapshot as empty or cancelled-as-retry', () => {
    const host = readFileSync(join(here, 'browserHost.ts'), 'utf8')
    assert.match(host, /snapshot_pending/)
    assert.match(host, /event: 'status'/)
    assert.match(host, /if \(lastErr === '已取消' \|\| cancels\.has\(packId\)\)/)
  })
})
