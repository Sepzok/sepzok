import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ApiSettings } from '../../types'
import {
  createByokProvider,
  normalizeEffortBindings,
} from './aiProviders.ts'
import {
  DEFAULT_EFFORT_MODEL,
  DEFAULT_EFFORT_MODELS,
  DEFAULT_MODELS,
  normalizeEffortModels,
  normalizeModelsList,
  resolveEffortModel,
  withResolvedModel,
} from './resolveEffortModel.ts'

const base = (partial: Partial<ApiSettings> = {}): ApiSettings => {
  const byok = createByokProvider({
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'sk-test',
    models: [...DEFAULT_MODELS],
  })
  const providers = partial.providers || [byok]
  const fromLegacyEffort = partial.effortModels
    ? Object.fromEntries(
        (
          ['turbo', 'standard', 'siege', 'uncapped'] as const
        ).map((tier) => [
          tier,
          {
            providerId: byok.id,
            modelId:
              (partial.effortModels?.[tier] as string | undefined) ||
              DEFAULT_EFFORT_MODEL,
          },
        ]),
      )
    : null
  const effortBindings =
    partial.effortBindings ||
    normalizeEffortBindings(fromLegacyEffort, providers)
  return {
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'sk-test',
    model: 'deepseek-v4-flash',
    aiTransport: 'byok',
    models: [...DEFAULT_MODELS],
    effortModels: { ...DEFAULT_EFFORT_MODELS },
    ...partial,
    providers,
    effortBindings,
  }
}

describe('normalizeModelsList', () => {
  it('defaults to flash/pro and includes fallback model', () => {
    assert.deepEqual(normalizeModelsList(undefined, 'deepseek-flash'), [
      'deepseek-flash',
      'deepseek-v4-pro',
    ])
    assert.deepEqual(normalizeModelsList([], 'gpt-4o-mini'), [
      'deepseek-flash',
      'deepseek-v4-pro',
      'gpt-4o-mini',
    ])
  })

  it('dedupes and preserves order', () => {
    assert.deepEqual(
      normalizeModelsList(
        [' a ', 'b', 'a', '', 'b'],
        'deepseek-v4-flash',
      ),
      ['a', 'b', 'deepseek-v4-flash'],
    )
  })
})

describe('normalizeEffortModels', () => {
  it('defaults all tiers to flash', () => {
    const models = normalizeModelsList(DEFAULT_MODELS, 'deepseek-v4-flash')
    assert.deepEqual(
      normalizeEffortModels(undefined, models, 'deepseek-v4-flash'),
      DEFAULT_EFFORT_MODELS,
    )
  })

  it('rejects ids outside catalog', () => {
    const models = ['deepseek-flash', 'deepseek-v4-pro']
    const map = normalizeEffortModels(
      { siege: 'missing-model', turbo: 'deepseek-v4-pro' },
      models,
      'deepseek-flash',
    )
    assert.equal(map.turbo, 'deepseek-v4-pro')
    assert.equal(map.siege, DEFAULT_EFFORT_MODEL)
  })
})

describe('resolveEffortModel', () => {
  it('returns flash for every default tier', () => {
    const settings = base()
    for (const tier of ['turbo', 'standard', 'siege', 'uncapped'] as const) {
      assert.equal(resolveEffortModel(settings, tier), 'deepseek-flash')
    }
  })

  it('honors custom siege mapping', () => {
    const settings = base({
      effortModels: {
        ...DEFAULT_EFFORT_MODELS,
        siege: 'deepseek-v4-pro',
      },
    })
    assert.equal(resolveEffortModel(settings, 'siege'), 'deepseek-v4-pro')
    assert.equal(resolveEffortModel(settings, 'turbo'), 'deepseek-flash')
  })

  it('withResolvedModel overrides model only', () => {
    const settings = base({
      effortModels: {
        ...DEFAULT_EFFORT_MODELS,
        uncapped: 'deepseek-v4-pro',
      },
    })
    const next = withResolvedModel(settings, 'uncapped')
    assert.equal(next.model, 'deepseek-v4-pro')
    assert.equal(next.baseUrl, settings.baseUrl)
    assert.equal(next.apiKey, settings.apiKey)
  })
})
