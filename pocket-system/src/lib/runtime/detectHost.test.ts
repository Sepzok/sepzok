import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isDetectBridgeRequest } from './detectHost.ts'

describe('detectHost bridge surface', () => {
  it('accepts watch/stop and rejects pixel or detectFrame methods', () => {
    assert.equal(
      isDetectBridgeRequest({
        source: 'sepzok-detect',
        type: 'request',
        id: 1,
        method: 'watch',
      }),
      true,
    )
    assert.equal(
      isDetectBridgeRequest({
        source: 'sepzok-detect',
        type: 'request',
        id: 2,
        method: 'stop',
      }),
      true,
    )
    assert.equal(
      isDetectBridgeRequest({
        source: 'sepzok-detect',
        type: 'request',
        id: 3,
        method: 'detectFrame',
      }),
      false,
    )
    assert.equal(
      isDetectBridgeRequest({
        source: 'sepzok-detect',
        type: 'request',
        id: 4,
        method: 'detect',
        params: { dataUrl: 'x' },
      }),
      false,
    )
  })
})
