import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DEFAULT_OFFICIAL_AI_MODEL,
  normalizeOfficialAiModels,
  OFFICIAL_AI_MODELS,
  pickOfficialAiModel,
} from './officialAiModels.ts'

describe('officialAiModels', () => {
  it('has an empty catalog when the access plugin is absent', () => {
    assert.deepEqual([...OFFICIAL_AI_MODELS], [])
    assert.equal(DEFAULT_OFFICIAL_AI_MODEL, '')
  })

  it('keeps an explicit list and does not invent a default', () => {
    assert.deepEqual(normalizeOfficialAiModels(null), [])
    assert.deepEqual(normalizeOfficialAiModels(['kept-model']), ['kept-model'])
    assert.equal(pickOfficialAiModel('kept-model', ['kept-model', 'other']), 'kept-model')
    assert.equal(pickOfficialAiModel('missing', ['kept-model']), 'kept-model')
    assert.equal(pickOfficialAiModel('missing', []), '')
  })
})
