import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import type { ApiSettings } from '../../types'
import type { ListedAiSource } from '../capability/contributions.ts'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  ONDEVICE_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
} from './aiProviders.ts'
import { configSetsFromEffortBindings } from './configSets.ts'
import {
  adoptOwnAiIfOfficialUnavailable,
  parseOfficialLlmCatalog,
} from './officialCatalog.ts'
import {
  ONDEVICE_MODEL_MINICPM5_2B_ID,
  ONDEVICE_MODEL_QWEN35_4B_ID,
} from './ondevice/ids.ts'
import {
  buildStudioComposerModelGroups,
  isOnlineOfficialPoolEntry,
  studioComposerSelectedChip,
} from './studioModelGroups.ts'
import { aiChannelOrder } from '../cloud/preferOfficialCloud.ts'

before(() => {
  installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
})
after(() => {
  installChannelSlot(null)
})

function settingsWithAllProviders(): ApiSettings {
  const providers = [
    createOfficialProvider(['qwen3.5-flash', 'qwen3.5-plus']),
    createByokProvider({
      apiKey: 'sk-byok',
      models: ['deepseek-chat'],
    }),
    createOnDeviceProvider(),
  ]
  const effortBindings = {
    turbo: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: 'qwen3.5-flash' },
    standard: {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      modelId: 'qwen3.5-flash',
    },
    siege: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: 'qwen3.5-plus' },
    uncapped: {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      modelId: 'qwen3.5-plus',
    },
  }
  return {
    providers,
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({ providers, effortBindings }),
  }
}

const mixedCatalog = parseOfficialLlmCatalog({
  capabilities: {
    text: {
      standard: {
        modelId: 'qwen3.5-flash',
        label: 'Flash',
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        providerName: 'Sepzok',
      },
    },
  },
  modelPool: [
    {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      providerName: 'Sepzok',
      modelId: 'qwen3.5-flash',
      label: 'Flash',
      categories: ['llm'],
    },
    {
      providerId: ONDEVICE_PROVIDER_ID,
      providerName: 'On device',
      modelId: ONDEVICE_MODEL_MINICPM5_2B_ID,
      label: 'MiniCPM5 2B',
      categories: ['llm'],
    },
  ],
})

function sourceRow(kind: ListedAiSource['kind'], order: number): ListedAiSource {
  return {
    id: kind,
    pluginId: `${kind}-plugin`,
    kind,
    titleKey: `settings.ai.channel.${kind}`,
    order,
  }
}

const ALL_SOURCES: readonly ListedAiSource[] = [
  sourceRow('pocket_official', 1),
  sourceRow('byok', 2),
  sourceRow('ondevice', 3),
]

describe('studioModelGroups', () => {
  it('keeps official, BYOK, and on-device models in separate groups', () => {
    const groups = buildStudioComposerModelGroups({
      settings: settingsWithAllProviders(),
      catalog: mixedCatalog,
      writeTier: 'standard',
      installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
      onDeviceOnly: false,
      includeOfficial: true,
      includeByok: true,
      includeOnDevice: true,
      onDeviceTitle: (id) => id,
      sources: ALL_SOURCES,
    })
    assert.deepEqual(
      groups.map((group) => group.id),
      aiChannelOrder(),
    )
    const official = groups.find((group) => group.id === 'official')!
    const byok = groups.find((group) => group.id === 'byok')!
    const local = groups.find((group) => group.id === 'ondevice')!
    const officialIds = official.models.map((m) => m.modelId)
    const byokIds = byok.models.map((m) => m.modelId)
    const localIds = local.models.map((m) => m.modelId)
    assert.ok(officialIds.includes('qwen3.5-flash'))
    assert.equal(officialIds.includes(ONDEVICE_MODEL_MINICPM5_2B_ID), false)
    assert.equal(
      official.models.some((m) => m.providerId === ONDEVICE_PROVIDER_ID),
      false,
    )
    assert.ok(byokIds.includes('deepseek-chat'))
    assert.equal(byokIds.includes('qwen3.5-flash'), false)
    assert.equal(byokIds.includes(ONDEVICE_MODEL_MINICPM5_2B_ID), false)
    assert.ok(localIds.includes(ONDEVICE_MODEL_MINICPM5_2B_ID))
    assert.ok(localIds.includes(ONDEVICE_MODEL_QWEN35_4B_ID))
    assert.equal(localIds.includes('qwen3.5-flash'), false)
    const seen = new Set<string>()
    for (const group of groups) {
      for (const model of group.models) {
        assert.equal(seen.has(model.modelId), false, model.modelId)
        seen.add(model.modelId)
      }
    }
  })

  it('does not treat on-device catalog rows as official', () => {
    assert.equal(
      isOnlineOfficialPoolEntry({
        providerId: ONDEVICE_PROVIDER_ID,
        modelId: ONDEVICE_MODEL_MINICPM5_2B_ID,
      }),
      false,
    )
    assert.equal(
      isOnlineOfficialPoolEntry({
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId: ONDEVICE_MODEL_MINICPM5_2B_ID,
      }),
      false,
    )
    assert.equal(
      isOnlineOfficialPoolEntry({
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId: 'qwen3.5-flash',
      }),
      true,
    )
  })

  it('names the chip from the selected group only', () => {
    const settings = settingsWithAllProviders()
    settings.effortBindings = {
      ...settings.effortBindings,
      standard: {
        providerId: ONDEVICE_PROVIDER_ID,
        modelId: ONDEVICE_MODEL_MINICPM5_2B_ID,
      },
    }
    const groups = buildStudioComposerModelGroups({
      settings,
      catalog: mixedCatalog,
      writeTier: 'standard',
      installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
      onDeviceOnly: false,
      includeOfficial: true,
      includeByok: true,
      includeOnDevice: true,
      onDeviceTitle: (id) =>
        id === ONDEVICE_MODEL_MINICPM5_2B_ID ? 'MiniCPM5 2B' : id,
      sources: ALL_SOURCES,
    })
    const chip = studioComposerSelectedChip({
      groups,
      fallbackLabel: 'Flash',
    })
    assert.equal(chip.groupId, 'ondevice')
    assert.equal(chip.modelLabel, 'MiniCPM5 2B')
  })

  it('selects keyed own AI after leftover official bindings are adopted', () => {
    const leftover = settingsWithAllProviders()
    const groups = buildStudioComposerModelGroups({
      settings: adoptOwnAiIfOfficialUnavailable(leftover, {
        officialAvailable: false,
      }),
      catalog: mixedCatalog,
      writeTier: 'standard',
      installedModelIds: [],
      onDeviceOnly: false,
      includeOfficial: false,
      includeByok: true,
      includeOnDevice: false,
      onDeviceTitle: (id) => id,
      sources: ALL_SOURCES,
    })
    const chip = studioComposerSelectedChip({
      groups,
      fallbackLabel: 'Flash',
    })
    assert.equal(chip.groupId, 'byok')
    assert.ok(groups[0]?.models.some((model) => model.selected))
    assert.equal(
      groups[0]?.models.some((model) => model.providerId === POCKET_OFFICIAL_PROVIDER_ID),
      false,
    )
  })

  it('only emits the BYOK group when only byok is registered', () => {
    const groups = buildStudioComposerModelGroups({
      settings: settingsWithAllProviders(),
      catalog: mixedCatalog,
      writeTier: 'standard',
      installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
      onDeviceOnly: false,
      includeOfficial: true,
      includeByok: true,
      includeOnDevice: true,
      onDeviceTitle: (id) => id,
      sources: [sourceRow('byok', 2)],
    })
    assert.deepEqual(
      groups.map((group) => group.id),
      ['byok'],
    )
    assert.ok(
      groups[0]?.models.some((m) => m.modelId === 'deepseek-chat'),
    )
  })

  it('omits the on-device group when ondevice is not registered, even with installed models', () => {
    const groups = buildStudioComposerModelGroups({
      settings: settingsWithAllProviders(),
      catalog: mixedCatalog,
      writeTier: 'standard',
      installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
      onDeviceOnly: false,
      includeOfficial: true,
      includeByok: true,
      includeOnDevice: true,
      onDeviceTitle: (id) => id,
      sources: [sourceRow('pocket_official', 1), sourceRow('byok', 2)],
    })
    assert.equal(groups.some((group) => group.id === 'ondevice'), false)
    assert.deepEqual(
      groups.map((group) => group.id),
      aiChannelOrder().filter((id) => id !== 'ondevice'),
    )
  })

  it('returns no groups when no source is registered', () => {
    const base = {
      settings: settingsWithAllProviders(),
      catalog: mixedCatalog,
      writeTier: 'standard' as const,
      installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
      includeOfficial: true,
      includeByok: true,
      includeOnDevice: true,
      onDeviceTitle: (id: string) => id,
    }
    assert.deepEqual(
      buildStudioComposerModelGroups({ ...base, onDeviceOnly: false, sources: [] }),
      [],
    )
    assert.deepEqual(
      buildStudioComposerModelGroups({ ...base, onDeviceOnly: true, sources: [] }),
      [],
    )
  })
})
