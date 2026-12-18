import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { catalogPreset } from '../web/catalog.ts'
import {
  DEFAULT_OPENAI_MODELS,
  DEFAULT_OPENAI_PROVIDER_ID,
  OPENAI_DEFAULT_MODEL,
  openaiPreset,
} from '../web/preset.ts'

describe('openai preset', () => {
  it('is not the default BYOK preset', () => {
    assert.equal(openaiPreset.default, false)
    assert.equal(openaiPreset.protocol, 'chat_completions')
    assert.equal(openaiPreset.baseUrl, 'https://api.openai.com/v1')
    assert.equal(openaiPreset.hostIncludes, 'api.openai.com')
    assert.equal(DEFAULT_OPENAI_PROVIDER_ID, 'byok_openai')
    assert.equal(OPENAI_DEFAULT_MODEL, 'gpt-6-luna')
    assert.deepEqual(DEFAULT_OPENAI_MODELS, [
      'gpt-6-luna',
      'gpt-6.2-sol',
      'gpt-6.2-astra',
    ])
    assert.equal(openaiPreset.visionModel, 'gpt-6-luna')
    assert.equal(openaiPreset.proModel, 'gpt-6.2-astra')
    assert.deepEqual(openaiPreset.aliases, {})
    assert.equal(catalogPreset.pluginId, 'ai-preset-openai')
    assert.equal(catalogPreset.providerId, openaiPreset.providerId)
    assert.equal(catalogPreset.protocol, 'chat_completions')
  })
})
