import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ApiSettings } from '../../types'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  ONDEVICE_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
} from './aiProviders.ts'
import { configSetsFromEffortBindings } from './configSets.ts'
import { parseOfficialLlmCatalog } from './officialCatalog.ts'
import {
  applyLocalSlotBinding,
  catalogHasCustomSlots,
  applyLocalDialogueBinding,
  officialCustomizeDialogueBody,
  officialMobilePool,
  officialRestoreRecommendedBody,
  officialSelectPairingBody,
  resolveStudioRunModel,
  resolveTextSlotLabel,
  studioWriteTier,
} from './slotPrefs.ts'
import { ONDEVICE_MODEL_MINICPM5_2B_ID } from './ondevice/ids.ts'

function baseSettings(): ApiSettings {
  const providers = [
    createOfficialProvider(['qwen-flash', 'qwen-plus']),
    createByokProvider({ apiKey: 'sk-byok' }),
  ]
  const effortBindings = {
    turbo: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: 'qwen-flash' },
    standard: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: 'qwen-plus' },
    siege: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: 'qwen-plus' },
    uncapped: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: 'qwen-plus' },
  }
  return {
    providers,
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({ providers, effortBindings }),
  }
}

describe('slotPrefs', () => {
  it('maps auto and unknown effort to the standard write tier', () => {
    assert.equal(studioWriteTier('auto'), 'standard')
    assert.equal(studioWriteTier('siege'), 'siege')
    assert.equal(studioWriteTier('nope'), 'standard')
  })

  it('resolves the Studio run model from the run tier, not the standard leftover', () => {
    const official = createOfficialProvider(['qwen-flash', 'qwen-plus'])
    const ondevice = createOnDeviceProvider()
    const effortBindings = {
      turbo: { providerId: official.id, modelId: 'qwen-flash' },
      standard: { providerId: official.id, modelId: 'qwen-plus' },
      siege: { providerId: official.id, modelId: 'qwen-plus' },
      uncapped: { providerId: official.id, modelId: 'qwen-plus' },
    }
    const base: ApiSettings = {
      providers: [official, ondevice],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      ...projectLegacyFields({ providers: [official, ondevice], effortBindings }),
    }
    const siegeMinicpm = applyLocalSlotBinding(base, 'text', 'siege', {
      providerId: ONDEVICE_PROVIDER_ID,
      modelId: ONDEVICE_MODEL_MINICPM5_2B_ID,
    })
    assert.equal(siegeMinicpm.model, 'qwen-plus')
    assert.equal(
      resolveStudioRunModel(siegeMinicpm, 'siege'),
      ONDEVICE_MODEL_MINICPM5_2B_ID,
    )
    assert.equal(resolveStudioRunModel(siegeMinicpm, 'standard'), 'qwen-plus')
  })

  it('official dialogue write only binds text tiers', () => {
    const body = officialCustomizeDialogueBody({
      providerId: 'tokenhub',
      modelId: 'fast-x',
    })
    assert.equal(body.customizeEnabled, true)
    const ref = { providerId: 'tokenhub', modelId: 'fast-x' }
    assert.deepEqual(body.customBindings?.text, {
      turbo: ref,
      standard: ref,
      siege: ref,
      uncapped: ref,
    })
    assert.equal(body.customBindings?.visual_understanding, undefined)
  })

  it('restore recommended and pairing switch clear custom bindings', () => {
    assert.deepEqual(officialRestoreRecommendedBody(), {
      customizeEnabled: false,
      customBindings: null,
    })
    assert.deepEqual(officialSelectPairingBody('cheap'), {
      preferredConfigSetId: 'cheap',
      customBindings: null,
      customizeEnabled: false,
    })
  })

  it('writes one local text tier without touching the others', () => {
    const next = applyLocalSlotBinding(baseSettings(), 'text', 'turbo', {
      providerId: 'byok_deepseek',
      modelId: 'deepseek-v4-flash',
    })
    assert.equal(next.effortBindings.turbo.providerId, 'byok_deepseek')
    assert.equal(next.effortBindings.turbo.modelId, 'deepseek-flash')
    assert.equal(
      next.effortBindings.standard.providerId,
      POCKET_OFFICIAL_PROVIDER_ID,
    )
    assert.equal(next.effortBindings.standard.modelId, 'qwen-plus')
  })

  it('dialogue bind writes every text tier and leaves visual on a vision model', () => {
    const next = applyLocalDialogueBinding(baseSettings(), {
      providerId: 'byok_deepseek',
      modelId: 'deepseek-v4-flash',
    })
    for (const tier of ['turbo', 'standard', 'siege', 'uncapped'] as const) {
      assert.equal(next.effortBindings[tier].providerId, 'byok_deepseek')
      assert.equal(next.effortBindings[tier].modelId, 'deepseek-flash')
      assert.notEqual(
        next.configSets?.local?.bindings?.visual_understanding?.[tier]?.modelId,
        'deepseek-flash',
      )
    }
  })

  it('resolves official catalog label when the local slot matches', () => {
    const settings = applyLocalSlotBinding(baseSettings(), 'text', 'standard', {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      modelId: 'std-x',
    })
    const catalog = parseOfficialLlmCatalog({
      capabilities: {
        text: {
          standard: {
            modelId: 'std-x',
            label: 'Plus',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
        },
      },
      customizeEnabled: true,
      modelPool: [
        {
          providerId: 'tokenhub',
          providerName: 'TokenHub',
          modelId: 'std-x',
          label: 'Plus',
          categories: ['llm', 'language'],
        },
        {
          providerId: 'tokenhub',
          providerName: 'TokenHub',
          modelId: 'vl-x',
          label: 'VL',
          categories: ['visual_understanding'],
        },
      ],
    })
    assert.ok(catalog)
    assert.equal(catalogHasCustomSlots(catalog), true)
    assert.equal(
      resolveTextSlotLabel({
        settings,
        catalog,
        tier: 'standard',
      }),
      'Plus',
    )
    const pool = officialMobilePool(catalog)
    assert.equal(pool.length, 1)
    assert.equal(pool[0]?.modelId, 'std-x')
    const visionFirst = officialMobilePool({
      ...catalog,
      modelPool: [
        {
          providerId: 'tokenhub',
          providerName: 'TokenHub',
          modelId: 'vl-x',
          label: 'VL',
          categories: ['visual_understanding'],
        },
        {
          providerId: 'tokenhub',
          providerName: 'TokenHub',
          modelId: 'std-x',
          label: 'Plus',
          categories: ['llm', 'language'],
        },
      ],
    })
    assert.equal(visionFirst.length, 1)
    assert.equal(visionFirst[0]?.modelId, 'std-x')
    const oversized = officialMobilePool({
      ...catalog,
      modelPool: [
        ...(catalog.modelPool || []),
        {
          providerId: 'tokenhub',
          providerName: 'TokenHub',
          modelId: 'extra-x',
          label: 'Extra',
          categories: ['llm'],
        },
      ],
    })
    assert.equal(oversized.length, 2)
    const fallback = officialMobilePool(null)
    assert.equal(fallback.length, 0)
    const emptyOfficial = officialMobilePool({
      ...catalog,
      modelPool: [],
    })
    assert.equal(emptyOfficial.length, 0)
    const leakedOnDevice = officialMobilePool({
      ...catalog,
      modelPool: [
        ...(catalog.modelPool || []),
        {
          providerId: ONDEVICE_PROVIDER_ID,
          providerName: 'On device',
          modelId: ONDEVICE_MODEL_MINICPM5_2B_ID,
          label: 'MiniCPM5 2B',
          categories: ['llm'],
        },
      ],
    })
    assert.equal(
      leakedOnDevice.some((entry) => entry.modelId === ONDEVICE_MODEL_MINICPM5_2B_ID),
      false,
    )
    assert.equal(
      leakedOnDevice.some((entry) => entry.providerId === ONDEVICE_PROVIDER_ID),
      false,
    )
  })

  it('uses the on-device title when that slot is bound locally', () => {
    const bound = applyLocalSlotBinding(baseSettings(), 'text', 'standard', {
      providerId: ONDEVICE_PROVIDER_ID,
      modelId: 'qwen35-4b',
    })
    assert.equal(
      resolveTextSlotLabel({
        settings: bound,
        tier: 'standard',
        onDeviceTitle: (id) => (id === 'qwen35-4b' ? '本机 4B' : id),
      }),
      '本机 4B',
    )
  })
})
