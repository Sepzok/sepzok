import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ideaCapabilitiesForGroup,
  ideaCombosForLane,
} from '../../../src/lib/createGuide/ideaCapabilities.ts'
import {
  AI_HUB_GROUPS,
  aiHubGroupedPurposeRows,
  aiHubPurposeRows,
} from '../../../src/lib/llm/aiHubPurposes.ts'
import { listedModelCategoryGroups } from '../../../src/lib/llm/modelCategories.ts'
import { configSetsFromEffortBindings } from '../../../src/lib/llm/configSets.ts'
import {
  createByokProvider,
  projectLegacyFields,
} from '../../../src/lib/llm/aiProviders.ts'
import type { ApiSettings } from '../../../src/types.ts'
import { applyHostPlugin, unregisterHostPlugin } from '../../../src/lib/capability/context.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'
import { installChannelSlot } from '../../../src/lib/capability/query.ts'
import { listCapabilityModules } from '../../../src/lib/capability/modules/registry.ts'
import { SPEECH_TTS_CLOUD_ID } from '../../../src/lib/speech/ondevice/ids.ts'
import {
  hostPlugin,
  hostRegistration,
  registerBundledSpeechSynthesisListing,
} from './host-units/speech-synthesis.ts'
import { registerSpeechTtsFacade } from './registerSpeechTtsFacade.ts'
import {
  hostPlugin as speechTtsFacade,
  hostRegistration as speechTtsFacadeRegistration,
} from './host-units/speech-tts-facade.ts'
import { listContributions } from '../../../src/lib/capability/contributions.ts'
import { collectHostRuntimeInput } from '../../../src/lib/capability/input.ts'

const CORE_FILES = [
  'src/components/AiHubPanel.tsx',
  'src/components/CapabilityModulesPanel.tsx',
  'plugins/speech-capture/web/SpeechSettingsPanel.tsx',
  'src/lib/llm/aiHubPurposes.ts',
  'src/lib/llm/modelCategories.ts',
  'src/lib/createGuide/ideaCapabilities.ts',
  'src/lib/capability/modules/official.ts',
  'src/views/SettingsView.tsx',
]

const PLUGIN_MARKERS = ['plugins/speech-synthesis']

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

function hubCapabilities(): string[] {
  return aiHubPurposeRows(settings()).map((row) => row.capability)
}

function registerSpeech(capability: 'on' | 'off'): void {
  registerCatalogHostPlugin(hostPlugin, hostRegistration)
  applyHostPlugin('speech-synthesis')
  installChannelSlot({ capabilities: { 'speech.synthesis': capability } })
}

describe('speech synthesis plugin', () => {
  afterEach(() => {
    unregisterHostPlugin('speech-synthesis')
    unregisterHostPlugin('speech-tts-facade')
    installChannelSlot(null)
  })

  it('hides speech synthesis when the plugin is off or not registered', () => {
    installChannelSlot({ capabilities: {} })
    registerSpeech('off')
    assert.equal(hubCapabilities().includes('speech_synthesis'), false)
    assert.equal(
      listedModelCategoryGroups().some((group) => group.id === 'audio'),
      false,
    )
    assert.deepEqual(ideaCapabilitiesForGroup('speaker').map((row) => row.id), [])
    assert.equal(
      ideaCombosForLane('device').some((row) => row.id === 'voice-chat'),
      false,
    )
    assert.equal(
      ideaCombosForLane('network').some((row) => row.id === 'voice-chat-online'),
      false,
    )
    assert.equal(
      listCapabilityModules().some((mod) => mod.id === SPEECH_TTS_CLOUD_ID),
      false,
    )

    unregisterHostPlugin('speech-synthesis')
    installChannelSlot({ capabilities: { 'speech.synthesis': 'on' } })
    assert.equal(hubCapabilities().includes('speech_synthesis'), false)
    assert.deepEqual(ideaCapabilitiesForGroup('speaker'), [])
  })

  it('shows the voice purpose, audio category, and read-aloud chips when enabled', () => {
    registerSpeech('on')
    assert.equal(hubCapabilities().includes('speech_synthesis'), true)
    const grouped = aiHubGroupedPurposeRows([
      {
        capability: 'text',
        providerId: null,
        providerName: null,
        modelId: null,
        unavailable: false,
      },
      {
        capability: 'speech_synthesis',
        providerId: null,
        providerName: null,
        modelId: null,
        unavailable: false,
      },
    ])
    assert.deepEqual(
      grouped.map((group) => group.id),
      ['dialogue', 'voice'],
    )
    assert.deepEqual(
      grouped.find((group) => group.id === 'voice')?.rows.map((row) => row.capability),
      ['speech_synthesis'],
    )
    const audio = listedModelCategoryGroups().find((group) => group.id === 'audio')
    assert.equal(audio?.labelKey, 'settings.ai.category.audio')
    assert.deepEqual(ideaCapabilitiesForGroup('speaker').map((row) => row.id), [
      'speech_synthesis',
      'speech_synthesis_online',
    ])
    assert.equal(
      ideaCombosForLane('device').some((row) => row.id === 'voice-chat'),
      true,
    )
    assert.ok(listCapabilityModules().some((mod) => mod.id === SPEECH_TTS_CLOUD_ID))
  })

  it('shows the row for an already bundled speech unit without the capability switch', () => {
    installChannelSlot({ capabilities: {} })
    registerBundledSpeechSynthesisListing()
    assert.equal(hubCapabilities().includes('speech_synthesis'), true)
    assert.equal(
      listedModelCategoryGroups().some((group) => group.id === 'audio'),
      true,
    )
    assert.deepEqual(ideaCapabilitiesForGroup('speaker').map((row) => row.id), [
      'speech_synthesis',
      'speech_synthesis_online',
    ])
  })

  it('keeps speech synthesis out of the static hub groups', () => {
    const capabilities = AI_HUB_GROUPS.flatMap((group) => group.capabilities)
    assert.equal(capabilities.includes('speech_synthesis'), false)
    const grouped = aiHubGroupedPurposeRows([
      {
        capability: 'text',
        providerId: null,
        providerName: null,
        modelId: null,
        unavailable: false,
      },
    ])
    assert.deepEqual(
      grouped.map((group) => group.id),
      ['dialogue'],
    )
  })

  it('contributes modules hub prefer-playback when synthesis registers', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const components = join(here, '../../../src/components')
    const panel = readFileSync(join(components, 'CapabilityModulesPanel.tsx'), 'utf8')
    installChannelSlot({ capabilities: {} })
    const input = collectHostRuntimeInput()
    assert.equal(listContributions('capability.modulePanel', { input }).length, 0)
    registerSpeech('on')
    registerSpeechTtsFacade()
    const rows = listContributions('capability.modulePanel', {
      input: collectHostRuntimeInput(),
    })
    assert.equal(
      rows.some((row) => row.id === 'module-panel:speech-prefer-playback'),
      true,
    )
    assert.doesNotMatch(panel, /settings\.speech\.preferPlayback/)
    const contribSource = readFileSync(
      join(here, 'modulesHubPanelContributions.ts'),
      'utf8',
    )
    assert.match(contribSource, /module-panel:speech-prefer-playback/)
    assert.match(contribSource, /ModulesHubPreferPlaybackSection/)
  })

  it('contributes emotion engine settings only when synthesis facade units register', () => {
    installChannelSlot({ capabilities: {} })
    const input = collectHostRuntimeInput()
    const empty = listContributions('settings.page', { input }).some(
      (row) => row.settingsPage?.pageId === 'speech-emotion-engine',
    )
    assert.equal(empty, false)

    registerSpeech('on')
    registerCatalogHostPlugin(speechTtsFacade, speechTtsFacadeRegistration)
    applyHostPlugin('speech-tts-facade')
    const withFacade = listContributions('settings.page', { input }).some(
      (row) =>
        row.settingsPage?.pageId === 'speech-emotion-engine' &&
        row.pluginId === 'speech-tts-facade',
    )
    assert.equal(withFacade, true)
  })

  it('keeps plugin paths out of the host files that render these entries', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const root = [process.cwd(), join(here, '../../../')].find((dir) =>
      existsSync(join(dir, 'src/components/AiHubPanel.tsx')),
    )
    assert.ok(root)
    for (const rel of CORE_FILES) {
      const source = readFileSync(join(root, rel), 'utf8')
      for (const marker of PLUGIN_MARKERS) {
        assert.equal(source.includes(marker), false, `${rel} contains ${marker}`)
      }
    }
  })
})
