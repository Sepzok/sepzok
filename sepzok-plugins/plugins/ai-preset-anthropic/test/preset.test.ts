import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ANTHROPIC_DEFAULT_MODEL,
  DEFAULT_ANTHROPIC_MODELS,
  DEFAULT_ANTHROPIC_PROVIDER_ID,
  anthropicPreset,
} from '../web/preset.ts'

describe('anthropic preset', () => {
  it('is not the default BYOK preset', () => {
    assert.equal(anthropicPreset.default, false)
    assert.equal(anthropicPreset.protocol, 'messages')
    assert.equal(DEFAULT_ANTHROPIC_PROVIDER_ID, 'byok_anthropic')
    assert.equal(ANTHROPIC_DEFAULT_MODEL, 'claude-sonnet-5-5')
    assert.deepEqual(DEFAULT_ANTHROPIC_MODELS, [
      'claude-haiku-5-5',
      'claude-sonnet-5-5',
      'claude-opus-5-5',
      'claude-fable-5-2',
    ])
    assert.equal(anthropicPreset.visionModel, 'claude-sonnet-5-5')
    assert.equal(anthropicPreset.proModel, 'claude-opus-5-5')
    assert.deepEqual(anthropicPreset.aliases, {
      'claude-sonnet-4-5': 'claude-sonnet-5-5',
      'claude-opus-4-5': 'claude-opus-5-5',
      'claude-haiku-4-5': 'claude-haiku-5-5',
    })
  })
})