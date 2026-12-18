import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { installTranslateBridge } from './translateBridge.ts'

describe('installTranslateBridge', () => {
  it('exposes sepzok.translate and posts to the host', () => {
    const src = installTranslateBridge()
    assert.match(src, /window\.sepzok\.translate/)
    assert.match(src, /source: 'sepzok-translate'/)
    assert.doesNotMatch(src, /offline|online|pocket\.ai|pocket\.slm/)
  })
})
