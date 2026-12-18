import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '../../..')

function timeoutBlock(src: string, logMarker: string): string {
  const logIdx = src.indexOf(logMarker)
  assert.ok(logIdx >= 0, `missing ${logMarker}`)
  const catchIdx = src.lastIndexOf('catch (e: TimeoutException)', logIdx)
  assert.ok(catchIdx >= 0, `no TimeoutException before ${logMarker}`)
  const throwIdx = src.indexOf('throw ', logIdx)
  assert.ok(throwIdx > logIdx, `no throw after ${logMarker}`)
  return src.slice(catchIdx, throwIdx + 120)
}

describe('on-device infer timeout must not unload JNI', () => {
  it('TimedCalls leaves the future running instead of cancel()', () => {
    const src = readFileSync(
      join(
        repo,
        'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/runtime/ondevice/EngineRestartGuard.kt',
      ),
      'utf8',
    )
    assert.match(src, /AbandonedCallException/)
    assert.doesNotMatch(src, /future\.cancel/)
  })

  it('speech timeout marks stuck and reaps later without unload in the catch', () => {
    const src = readFileSync(
      join(
        repo,
        'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechOnDeviceCore.kt',
      ),
      'utf8',
    )
    const first = timeoutBlock(src, 'speechInfer $kind timed out')
    assert.match(first, /guard\.markStuck\(\)/)
    assert.match(first, /reapAbandoned\(/)
    assert.doesNotMatch(first, /\bunload\(\)/)
    const recover = timeoutBlock(src, 'speechInfer $kind recover timed out')
    assert.match(recover, /guard\.markStuck\(\)/)
    assert.match(recover, /reapAbandoned\(/)
    assert.doesNotMatch(recover, /\bunload\(\)/)
  })

  it('llm timeout marks stuck, cancels, and reaps without releaseLoaded()', () => {
    const src = readFileSync(
      join(
        repo,
        'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmOnDeviceCore.kt',
      ),
      'utf8',
    )
    const first = timeoutBlock(src, 'llm chat timed out')
    assert.match(first, /llmGuard\.markStuck\(\)/)
    assert.match(first, /ChatEngine\.cancelRun\(\)/)
    assert.match(first, /reapAbandoned\(/)
    assert.doesNotMatch(first, /releaseLoaded\(\)/)
  })
})
