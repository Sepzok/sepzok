import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exampleIdsForIdeaCapabilities } from '../../../src/lib/agent/platform-examples/attach.ts'
import {
  ideaCapabilitiesForGroup,
  ideaGenerationCapabilityLabels,
} from '../../../src/lib/createGuide/ideaCapabilities.ts'
import {
  createByokProvider,
  projectLegacyFields,
} from '../../../src/lib/llm/aiProviders.ts'
import { aiHubPurposeRows, AI_HUB_GROUPS } from '../../../src/lib/llm/aiHubPurposes.ts'
import { configSetsFromEffortBindings } from '../../../src/lib/llm/configSets.ts'
import {
  MODEL_CATEGORY_GROUPS,
  listedModelCategoryGroups,
} from '../../../src/lib/llm/modelCategories.ts'
import type { ApiSettings } from '../../../src/types.ts'
import { registerHostPlugin, unregisterHostPlugin } from '../../../src/lib/capability/context.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'
import { installChannelSlot } from '../../../src/lib/capability/query.ts'
import { hostPlugin as imagePlugin, hostRegistration as imageRegistration } from './host-units/create-image.ts'
import { hostPlugin as videoPlugin, hostRegistration as videoRegistration } from '../../create-video/web/host-units/create-video.ts'
import { hostPlugin as meshPlugin, hostRegistration as meshRegistration } from '../../create-3d/web/host-units/create-3d.ts'
import { hostPlugin as assetsPlugin, hostRegistration as assetsRegistration } from '../../create-game-assets/web/host-units/create-game-assets.ts'

const PLUGIN_IDS = [
  'create-image',
  'create-video',
  'create-3d',
  'create-game-assets',
  'gen-bad',
] as const

const CORE_FILES = [
  'src/components/AiHubPanel.tsx',
  'src/lib/llm/aiHubPurposes.ts',
  'src/lib/llm/modelCategories.ts',
  'src/views/SettingsView.tsx',
  'src/lib/createGuide/ideaCapabilities.ts',
  'src/views/studio/view/useStudioIdeaScopeSendBar.tsx',
  'src/views/studio/view/useStudioIdeaScopeSend.ts',
  'src/lib/agent/platform-examples/attach.ts',
  'src/views/studio/agentRun/executeStudioAgentRun.ts',
]

const PLUGIN_MARKERS = [
  'plugins/create-image',
  'plugins/create-video',
  'plugins/create-3d',
  'plugins/create-game-assets',
  'create-image',
  'create-video',
  'create-3d',
  'create-game-assets',
  'create.image',
  'create.video',
  'create.3d',
  'create.gameAssets',
]

function settings(): ApiSettings {
  const providers = [createByokProvider({ name: '测试 BYOK' })]
  const effortBindings = {
    turbo: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
    standard: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
    siege: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
    uncapped: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
  }
  return {
    providers,
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({ providers, effortBindings }),
  }
}

function registerGenerationPlugins(): void {
  registerCatalogHostPlugin(imagePlugin, imageRegistration)
  registerCatalogHostPlugin(videoPlugin, videoRegistration)
  registerCatalogHostPlugin(meshPlugin, meshRegistration)
  registerCatalogHostPlugin(assetsPlugin, assetsRegistration)
}

function hubCapabilities(): string[] {
  return aiHubPurposeRows(settings()).map((row) => row.capability)
}

function ideaIds(): string[] {
  return ideaCapabilitiesForGroup('intelligence').map((row) => row.id)
}

describe('ai generation plugins', () => {
  afterEach(() => {
    for (const id of PLUGIN_IDS) unregisterHostPlugin(id)
    installChannelSlot(null)
  })

  it('hides generation entries when the plugins are off or not registered', () => {
    installChannelSlot({ capabilities: {} })
    registerGenerationPlugins()
    assert.equal(hubCapabilities().includes('image_generation'), false)
    assert.equal(hubCapabilities().includes('video_generation'), false)
    assert.equal(hubCapabilities().includes('mesh_3d'), false)
    assert.equal(hubCapabilities().includes('speech_synthesis'), false)
    assert.equal(
      listedModelCategoryGroups().some((group) => group.id === 'image_generation'),
      false,
    )
    assert.equal(ideaIds().includes('image'), false)
    assert.equal(ideaIds().includes('video'), false)
    assert.equal(ideaIds().includes('mesh_3d'), false)
    assert.equal(ideaIds().includes('game_assets'), false)
    assert.deepEqual(exampleIdsForIdeaCapabilities(['image']), [])
    assert.deepEqual(
      ideaGenerationCapabilityLabels(['image', 'video', 'mesh_3d', 'game_assets']),
      {},
    )

    for (const id of PLUGIN_IDS) unregisterHostPlugin(id)
    installChannelSlot({
      capabilities: {
        'create.image': 'on',
        'create.video': 'on',
        'create.3d': 'on',
        'create.gameAssets': 'on',
      },
    })
    assert.equal(hubCapabilities().includes('image_generation'), false)
    assert.equal(ideaIds().includes('image'), false)
  })

  it('shows each generation entry only after its plugin is registered and the capability is on', () => {
    registerGenerationPlugins()
    installChannelSlot({
      capabilities: {
        'create.image': 'on',
        'create.video': 'on',
        'create.3d': 'on',
        'create.gameAssets': 'on',
      },
    })
    const hub = hubCapabilities()
    assert.equal(hub.includes('image_generation'), true)
    assert.equal(hub.includes('video_generation'), true)
    assert.equal(hub.includes('mesh_3d'), true)
    assert.equal(hub.includes('speech_synthesis'), false)
    const categories = listedModelCategoryGroups().map((group) => group.id)
    assert.equal(categories.includes('image_generation'), true)
    assert.equal(categories.includes('video_generation'), true)
    assert.equal(categories.includes('mesh_3d'), true)
    assert.equal(categories.includes('embedding'), true)
    const ideas = ideaIds()
    assert.deepEqual(ideas.slice(-4), ['image', 'video', 'mesh_3d', 'game_assets'])
    for (const row of ideaCapabilitiesForGroup('intelligence')) {
      assert.ok(row.titleZh.trim())
      assert.ok(row.titleEn.trim())
    }
    assert.deepEqual(exampleIdsForIdeaCapabilities(['image']), [
      'ondevice-image-generate',
    ])
    assert.deepEqual(exampleIdsForIdeaCapabilities(['video', 'game_assets']), [])
    const labels = ideaGenerationCapabilityLabels([
      'image',
      'video',
      'mesh_3d',
      'game_assets',
      'speech_recognize',
    ])
    assert.deepEqual(Object.keys(labels).sort(), [
      'game_assets',
      'image',
      'mesh_3d',
      'video',
    ])
    for (const label of Object.values(labels)) {
      assert.ok(label.zh.trim())
      assert.ok(label.en.trim())
    }
  })

  it('drops a generation chip whose group is not a create-picker group', () => {
    installChannelSlot({ capabilities: { 'gen.bad': 'on' } })
    registerHostPlugin({
      id: 'gen-bad',
      kind: 'capability',
      space: 'gen.bad',
      provides: [],
      requires: [],
      layer: 'L0',
      titleKey: 'settings.ai.capability.image_generation',
      summaryKey: 'settings.ai.capability.image_generation',
      resolveState: () => 'pending',
      contributions: [
        {
          point: 'ai.generation',
          id: 'gen.bad',
          pluginId: 'gen-bad',
          aiGeneration: {
            capabilityId: 'gen.bad',
            purposeId: 'not_a_capability',
            categoryId: 'not_a_category',
            categoryLabelKey: 'settings.ai.category.imageGeneration',
            idea: {
              id: 'bad_idea',
              group: 'nope',
              lane: 'device',
              titleKey: 'settings.ai.capability.image_generation',
            },
          },
        },
      ],
    })
    assert.equal(ideaIds().includes('bad_idea'), false)
    assert.equal(hubCapabilities().includes('not_a_capability'), false)
    assert.equal(
      listedModelCategoryGroups().some(
        (group) => group.labelKey === 'settings.ai.category.imageGeneration',
      ),
      false,
    )
  })

  it('keeps generation purpose and category ids out of the static lists and out of core sources', () => {
    const grouped = AI_HUB_GROUPS.flatMap((group) => group.capabilities)
    assert.equal(grouped.includes('image_generation'), false)
    assert.equal(grouped.includes('video_generation'), false)
    assert.equal(grouped.includes('mesh_3d'), false)
    assert.equal(
      MODEL_CATEGORY_GROUPS.some((group) => group.id === 'image_generation'),
      false,
    )
    const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')
    for (const rel of CORE_FILES) {
      const text = readFileSync(join(root, rel), 'utf8')
      for (const marker of PLUGIN_MARKERS) {
        assert.equal(text.includes(marker), false, `${rel} names ${marker}`)
      }
    }
  })
})
