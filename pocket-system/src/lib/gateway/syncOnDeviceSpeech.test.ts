import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  resolveOnDeviceSpeechSyncPrereq,
} from './syncOnDeviceSpeech.ts'

describe('syncOnDeviceSpeech', () => {
  it('only requires gateway paired — no cloud login', () => {
    assert.deepEqual(resolveOnDeviceSpeechSyncPrereq({ paired: false }), {
      ready: false,
      reason: 'not_paired',
    })
    assert.deepEqual(resolveOnDeviceSpeechSyncPrereq({ paired: true }), {
      ready: true,
    })
  })
})
