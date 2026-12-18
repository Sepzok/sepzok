import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { installChannelSlot } from '../capability/query.ts'
import type { ListedAiSource } from '../capability/contributions.ts'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  DEFAULT_BYOK_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
} from './aiProviders.ts'
import {
  getCachedOfficialCatalog,
  parseOfficialLlmCatalog,
  setCachedOfficialCatalog,
} from './officialCatalog.ts'
import { configSetsFromEffortBindings } from './configSets.ts'
import {
  buildDialogueModelPickerGroups,
  dialogueModelHubPreview,
  dialogueModelNeedsAccount,
  titleKeyForRegisteredAiSource,
} from './dialogueModelPicker.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')

before(() => {
  installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
})
after(() => {
  installChannelSlot(null)
})

function sourceRow(
  kind: ListedAiSource['kind'],
  pluginId: string,
  order: number,
  titleKey: string,
): ListedAiSource {
  return { id: `${pluginId}-${kind}`, pluginId, kind, titleKey, order }
}

function minimalSettings() {
  const providers = [
    createOfficialProvider(['qwen3.5-flash']),
    createByokProvider({ name: 'Test provider', apiKey: 'sk-test', models: ['custom-chat'] }),
    createOnDeviceProvider(),
  ]
  const effortBindings = {
    turbo: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: 'qwen3.5-flash' },
    standard: {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      modelId: 'qwen3.5-flash',
    },
    siege: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: 'qwen3.5-flash' },
    uncapped: {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      modelId: 'qwen3.5-flash',
    },
  }
  return {
    providers,
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({ providers, effortBindings }),
  }
}

describe('dialogueModelPicker groups', () => {
  it('lists groups from registered ai.source rows including a fake plugin channel', () => {
    const fakeByok = sourceRow(
      'byok',
      'plugin-fake-channel',
      5,
      'settings.ai.channel.fakePlugin',
    )
    const sources: ListedAiSource[] = [
      sourceRow('pocket_official', 'official-ai-fixture', 1, 'settings.ai.channel.official'),
      fakeByok,
    ]
    const groups = buildDialogueModelPickerGroups({
      settings: minimalSettings(),
      sources,
      onDeviceTitle: (id) => id,
    })
    assert.ok(groups.some((group) => group.titleKey === fakeByok.titleKey))
    assert.equal(
      titleKeyForRegisteredAiSource(sources, 'byok'),
      'settings.ai.channel.fakePlugin',
    )
  })

  it('omits groups when that ai.source kind is not registered', () => {
    const sources: ListedAiSource[] = [
      sourceRow('pocket_official', 'official-ai-fixture', 1, 'settings.ai.channel.official'),
    ]
    const groups = buildDialogueModelPickerGroups({
      settings: minimalSettings(),
      sources,
      onDeviceTitle: (id) => id,
    })
    assert.ok(groups.every((group) => group.id === 'official'))
  })
})

describe('dialogueModelNeedsAccount / hub preview', () => {
  const t = (key: string, params?: Record<string, string>) => {
    if (params) {
      return `${key}:${Object.values(params).join('|')}`
    }
    return key
  }

  it('gates official binding without a session on official profile', () => {
    const settings = minimalSettings()
    assert.equal(
      dialogueModelNeedsAccount(settings, {
        hasSession: false,
        officialProfile: true,
      }),
      true,
    )
    assert.equal(
      dialogueModelHubPreview(
        settings,
        [
          sourceRow(
            'pocket_official',
            'official-ai-fixture',
            1,
            'settings.ai.channel.official',
          ),
        ],
        t,
        (id) => id,
        { hasSession: false, officialProfile: true },
      ),
      'settings.ai.dialogueModel.needLogin',
    )
  })

  it('does not gate when signed in or not on official profile', () => {
    const settings = minimalSettings()
    assert.equal(
      dialogueModelNeedsAccount(settings, {
        hasSession: true,
        officialProfile: true,
      }),
      false,
    )
    assert.equal(
      dialogueModelNeedsAccount(settings, {
        hasSession: false,
        officialProfile: false,
      }),
      false,
    )
  })

  for (const tier of ['turbo', 'standard'] as const) {
    it(`uses the first text tier for login and preview when ${tier} is BYOK`, (ctx) => {
      const build = globalThis as { __POCKET_CLOUD_BUILD__?: boolean }
      const original = build.__POCKET_CLOUD_BUILD__
      const cached = getCachedOfficialCatalog()
      ctx.after(() => {
        if (original === undefined) delete build.__POCKET_CLOUD_BUILD__
        else build.__POCKET_CLOUD_BUILD__ = original
        setCachedOfficialCatalog(cached)
      })
      build.__POCKET_CLOUD_BUILD__ = true
      const settings = minimalSettings()
      const effortBindings = {
        ...settings.effortBindings,
        [tier]: {
          providerId: DEFAULT_BYOK_PROVIDER_ID,
          modelId: 'custom-chat',
        },
      }
      const next = {
        ...settings,
        effortBindings,
        configSets: configSetsFromEffortBindings(effortBindings),
        ...projectLegacyFields({
          providers: settings.providers,
          effortBindings,
        }),
      }
      assert.equal(
        dialogueModelNeedsAccount(next, {
          hasSession: false,
          officialProfile: true,
        }),
        tier !== 'turbo',
      )
      const catalog = parseOfficialLlmCatalog({
        capabilities: {
          text: {
            turbo: { modelId: effortBindings.turbo.modelId, label: 'Official fast' },
            standard: { modelId: effortBindings.standard.modelId, label: 'Official standard' },
          },
        },
      })
      assert.ok(catalog)
      const preview = (bindings: typeof effortBindings) =>
        dialogueModelHubPreview(
          { ...next, effortBindings: bindings },
          [sourceRow('pocket_official', 'official-ai-fixture', 1, 'settings.ai.channel.official')],
          t,
          (id) => id,
          { hasSession: true, officialProfile: true },
        )
      const byok = 'settings.ai.dialogueModel.preview:Test provider|custom-chat'
      const official = 'settings.ai.dialogueModel.preview:settings.ai.channel.official|'
      setCachedOfficialCatalog(null)
      assert.equal(preview(effortBindings), tier === 'turbo' ? byok : official + 'qwen3.5-flash')
      setCachedOfficialCatalog(catalog)
      const expected = tier === 'turbo' ? byok : official + 'Official fast'
      assert.equal(preview(effortBindings), expected)
      // A stale legacy projection must not override the default config set.
      assert.equal(preview(settings.effortBindings), expected)
    })
  }
})

describe('dialogue model picker UI hardcoding guard', () => {
  const files = [
    'src/components/ai-settings/DialogueModelPickerSheet.tsx',
    'src/components/ai-settings/DialogueModelSettingsRow.tsx',
    'src/lib/llm/dialogueModelPicker.ts',
  ]
  const banned = /\b(deepseek|openai|anthropic)\b/i

  for (const rel of files) {
    it(`does not hardcode vendor ids in ${rel}`, () => {
      const text = readFileSync(join(root, rel), 'utf8')
      assert.equal(banned.test(text), false, rel)
    })
  }

  it('opens the picker from the dialogue model row without forcing account jump', () => {
    const row = readFileSync(
      join(root, 'src/components/ai-settings/DialogueModelSettingsRow.tsx'),
      'utf8',
    )
    assert.match(row, /dialogueModelHubPreview/)
    assert.match(row, /setOpen\(true\)/)
    assert.doesNotMatch(row, /requestMissingAiNavigateConfirm/)
    assert.doesNotMatch(row, /requestSettingsNavigateConfirm/)
    assert.doesNotMatch(row, /onNavigate\('online-account'\)/)
  })

  it('undownloaded picker rows explain before jumping to speech settings', () => {
    const sheet = readFileSync(
      join(root, 'src/components/ai-settings/DialogueModelPickerSheet.tsx'),
      'utf8',
    )
    assert.match(sheet, /requestSettingsNavigateConfirm/)
    assert.match(sheet, /downloadOnDeviceModel/)
    const confirmAt = sheet.indexOf('downloadOnDeviceModel')
    const navAt = sheet.indexOf("onNavigate('speech')", confirmAt)
    assert.ok(confirmAt >= 0)
    assert.ok(navAt > confirmAt)
  })
})

describe('AiHubPanel dialogue row wiring', () => {
  it('opens the in-page picker instead of ai-purpose for text', () => {
    const panel = readFileSync(
      join(root, 'src/components/AiHubPanel.tsx'),
      'utf8',
    )
    assert.match(panel, /DialogueModelSettingsRow/)
    assert.doesNotMatch(
      panel,
      /group\.id !== 'dialogue'[\s\S]{0,120}onNavigate\('ai-purpose'[\s\S]{0,40}text/,
    )
  })
})

describe('prefer official quota row structure', () => {
  it('uses SettingsNavRow for quota and subscribe actions', () => {
    const choice = readFileSync(
      join(root, 'src/components/online-settings/PreferOfficialCloudChoice.tsx'),
      'utf8',
    )
    assert.match(choice, /SettingsNavRow/)
    assert.match(choice, /testId="prefer-cloud-official-primary"/)
    assert.match(choice, /readPointsGate/)
    assert.doesNotMatch(choice, /prefer-cloud-action/)
    assert.doesNotMatch(choice, /prefer-cloud-panel/)
  })
})