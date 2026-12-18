import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  HOST_CAPTURE_GATE_MSG,
  installHostCaptureGate,
} from './hostCaptureGate.ts'

describe('installHostCaptureGate', () => {
  it('emits a classic snippet that blocks getUserMedia and MediaRecorder', () => {
    const src = installHostCaptureGate()
    assert.match(src, /__sepzokHostCaptureGate/)
    assert.match(src, /getUserMedia/)
    assert.match(src, /MediaRecorder/)
    assert.match(src, /sepzok\.speech/)
    assert.ok(src.includes(HOST_CAPTURE_GATE_MSG.slice(0, 12)))
  })
})
