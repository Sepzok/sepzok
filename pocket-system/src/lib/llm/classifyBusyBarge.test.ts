import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { classifyBusyBarge } from './classifyBusyBarge.ts'

describe('classifyBusyBarge', () => {
  it('parses kind and falls back to supplement', async () => {
    const kind = await classifyBusyBarge({
      draft: '颜色再深一点',
      complete: async () => '{"kind":"supplement"}',
    })
    assert.equal(kind, 'supplement')
    const fallback = await classifyBusyBarge({
      draft: '改口',
      complete: async () => 'not-json',
    })
    assert.equal(fallback, 'supplement')
  })
})
