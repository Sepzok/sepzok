import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { ContributedPackError, invokeContributedSystemOne } from './contributedPackRuntime.ts'

describe('contributed pack runtime', () => {
  it('reports the channel missing when the host bridge is absent', () => {
    assert.throws(
      () => invokeContributedSystemOne('decision.ondevice', { state: {}, questions: {} }),
      (err: unknown) => {
        assert.ok(err instanceof ContributedPackError)
        assert.equal(err.code, 'need_installed')
        return true
      },
    )
  })

  it('keeps native RPC ahead of the desktop path', () => {
    const src = readFileSync(new URL('./contributedPackRuntime.ts', import.meta.url), 'utf8')
    const call = src.slice(src.indexOf('function callRpc'))
    assert.ok(call.indexOf('hasNativeHostRpc') < call.indexOf('desktopEngineRpc'))
    assert.equal(src.includes('huggingface'), false)
    assert.equal(src.includes('pocket-api'), false)
    assert.equal(src.includes('zao' + 'get-api'), false)
  })
})
