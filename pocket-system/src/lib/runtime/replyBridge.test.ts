import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { installReplyBridge } from '../runtime/replyBridge.ts'

describe('installReplyBridge', () => {
  it('exposes reply helpers and never mentions sepzok-llm or sepzok.slm', () => {
    const src = installReplyBridge()
    assert.match(src, /window\.sepzok\.reply\s*=/)
    assert.match(src, /sepzok-reply-prefs/)
    assert.match(src, /sepzok-reply/)
    assert.match(src, /getProviders/)
    assert.match(src, /selectProvider/)
    assert.match(src, /onProvidersChange/)
    assert.match(src, /chat_completions',\s*\{\s*body:\s*body\s*\}/)
    assert.match(src, /opts\.tier/)
    assert.match(src, /body\.tier/)
    assert.doesNotMatch(src, /sepzok-llm/)
    assert.doesNotMatch(src, /window\.sepzok\.slm/)
    assert.doesNotMatch(src, /pocket\.ai/)
  })
})
