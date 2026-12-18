import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  byokCategoriesForModel,
  defaultByokModelCategories,
  defaultOfficialModelCategories,
  defaultOnDeviceModelCategories,
  languageModelsOnly,
  listedModelCategoryGroups,
  modelHasCategory,
  type ModelCategoryId,
  modelMatchesCapability,
  normalizeModelCategories,
  upgradeLanguageClassCategories,
} from './modelCategories.ts'

describe('modelCategories', () => {
  it('normalizes unknown/empty to language fallback', () => {
    assert.deepEqual(normalizeModelCategories(undefined), ['language'])
    assert.deepEqual(normalizeModelCategories([]), ['language'])
    assert.deepEqual(normalizeModelCategories(['nope', 'language']), [
      'language',
    ])
  })

  it('defaults: byok llm+tool_use; official includes visual+tool_use; on-device is slm', () => {
    assert.deepEqual(defaultByokModelCategories(), [
      'language',
      'llm',
      'tool_use',
    ])
    assert.ok(
      modelHasCategory(
        defaultOfficialModelCategories(),
        'visual_understanding',
      ),
    )
    assert.ok(modelHasCategory(defaultOfficialModelCategories(), 'llm'))
    assert.ok(modelHasCategory(defaultOfficialModelCategories(), 'tool_use'))
    assert.ok(modelHasCategory(defaultByokModelCategories(), 'tool_use'))
    assert.ok(
      modelHasCategory(
        byokCategoriesForModel('deepseek-flash'),
        'visual_understanding',
      ),
    )
    assert.ok(
      modelHasCategory(
        byokCategoriesForModel('deepseek-v4-flash-vision-exp'),
        'visual_understanding',
      ),
    )
    assert.equal(
      modelHasCategory(
        byokCategoriesForModel('deepseek-v4-pro'),
        'visual_understanding',
      ),
      false,
    )
    assert.deepEqual(defaultOnDeviceModelCategories(['visual_understanding']), [
      'slm',
      'visual_understanding',
    ])
  })

  it('text slot rejects slm-only; slm slot requires slm', () => {
    assert.equal(modelMatchesCapability(['llm', 'language'], 'text'), true)
    assert.equal(modelMatchesCapability(['language'], 'text'), true)
    assert.equal(modelMatchesCapability(['slm'], 'text'), false)
    assert.equal(modelMatchesCapability(['slm', 'llm', 'tool_use'], 'text'), true)
    assert.equal(modelMatchesCapability(['language'], 'chat'), true)
    assert.equal(modelMatchesCapability(['llm'], 'chat'), true)
    assert.equal(modelMatchesCapability(['slm'], 'chat'), false)
    assert.equal(modelMatchesCapability(['slm', 'visual_understanding'], 'slm'), true)
    assert.equal(modelMatchesCapability(['llm'], 'slm'), false)
  })

  it('upgradeLanguageClassCategories pins on-device to slm and promotes language → llm', () => {
    assert.deepEqual(
      upgradeLanguageClassCategories(['language', 'visual_understanding'], 'ondevice'),
      ['slm', 'visual_understanding'],
    )
    assert.deepEqual(
      upgradeLanguageClassCategories(['language', 'tool_use'], 'chat_completions'),
      ['language', 'tool_use', 'llm'],
    )
  })

  it('does not promote media-only models into the dialogue picker', () => {
    for (const category of ['image_generation', 'video_generation', 'audio'] as const) {
      const saved = upgradeLanguageClassCategories([category], 'chat_completions')
      assert.equal(modelMatchesCapability(saved, 'text'), false)
    }
  })

  it('does not list image understanding as a settings checkbox', () => {
    assert.equal(
      listedModelCategoryGroups().some((g) => g.id === 'visual_understanding'),
      false,
    )
    // Internal category still works for routing / vision guard.
    assert.equal(modelMatchesCapability(['language', 'visual_understanding'], 'visual_understanding'), true)
  })

  it('languageModelsOnly filters by category', () => {
    const models: { id: string; categories: ModelCategoryId[] }[] = [
      { id: 'a', categories: ['language'] },
      { id: 'b', categories: ['visual_understanding'] },
      { id: 'c', categories: ['language', 'visual_understanding'] },
    ]
    assert.deepEqual(
      languageModelsOnly(models).map((m) => m.id),
      ['a', 'c'],
    )
  })
})
