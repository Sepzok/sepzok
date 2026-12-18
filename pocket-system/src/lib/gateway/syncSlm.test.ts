import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { resolveSlmSyncPrereq } from './syncSlm.ts'

describe('resolveSlmSyncPrereq', () => {
  it('ready when paired and an SLM model is selected', () => {
    assert.deepEqual(
      resolveSlmSyncPrereq({ paired: true, slmReady: true }),
      { ready: true },
    )
  })

  it('skips when not paired', () => {
    assert.deepEqual(
      resolveSlmSyncPrereq({ paired: false, slmReady: true }),
      { ready: false, reason: 'not_paired' },
    )
  })

  it('syncs the saved model and does not name a catalog id', () => {
    const source = readFileSync(new URL('./syncSlm.ts', import.meta.url), 'utf8')
    assert.equal(source.includes('qwen35-08b'), false)
    assert.match(source, /prefs\.activeModelId\.trim\(\)/)
  })

  it('skips when SLM is not ready', () => {
    assert.deepEqual(
      resolveSlmSyncPrereq({ paired: true, slmReady: false }),
      { ready: false, reason: 'slm_not_ready' },
    )
  })
})
