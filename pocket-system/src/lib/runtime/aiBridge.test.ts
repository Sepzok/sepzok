import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { installAiBridge } from '../runtime/aiBridge.ts'

describe('installAiBridge', () => {
  it('exposes chat helpers and provider picker', () => {
    const src = installAiBridge()
    assert.match(src, /sepzap-ai-prefs/)
    assert.match(src, /getProviders/)
    assert.match(src, /selectProvider/)
    assert.match(src, /onProvidersChange/)
    assert.match(src, /chat_completions',\s*\{\s*body:\s*body\s*\}/)
  })
})
