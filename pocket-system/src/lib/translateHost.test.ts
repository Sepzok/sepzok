import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isTranslateBridgeRequest } from './translateHost.ts'

describe('translateHost', () => {
  it('accepts a pocket-translate request', () => {
    assert.equal(
      isTranslateBridgeRequest({
        source: 'sepzok-translate',
        type: 'request',
        id: 1,
        method: 'translate',
        params: { text: '今天天气真好' },
      }),
      true,
    )
  })

  it('rejects other channels', () => {
    assert.equal(isTranslateBridgeRequest(null), false)
    assert.equal(
      isTranslateBridgeRequest({
        source: 'sepzok-activity',
        type: 'request',
        id: 1,
        method: 'translate',
      }),
      false,
    )
  })
})
