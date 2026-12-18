import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ApiSettings } from '../../types.ts'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
} from './aiProviders.ts'
import type { ListedAiSource } from '../capability/contributions.ts'
import {
  AI_HUB_GROUPS,
  aiHubGroupedPurposeRows,
  aiHubPurposeRows,
  aiHubPurposeSetupTarget,
  aiHubSourceProviders,
  bindAiHubPurpose,
  hubListedCapabilityIds,
} from './aiHubPurposes.ts'
import { chatNetworkSettings, isChatNetworkReady } from '../capability/hostAiPath.ts'
import { saveSettingsModel, settingsModelOptions, settingsPurposeRows, sameSettingsModel, type SettingsModel } from './aiSettingsModels.ts'
import { chatCompletions } from '../chatClient.ts'
import { protocolWireById, type ProtocolWirePostOptions } from './protocolWireRegistry.ts'
import { withResolvedModel } from './resolveEffortModel.ts'
import { completeVisionCaption } from './captionUserImages.ts'
import { buildTranslateOnlineBody } from '../translate/online.ts'
import { resolveByokHttpWire } from './aiProviders.ts'
import { hostDialogueModel, hostDialogueSettings, hostStandardChatModel } from '../gateway/syncLlm.ts'
import { effectiveAiTransport } from '../cloud/preferOfficialCloud.ts'
import { adoptOwnAiIfOfficialUnavailable } from './officialCatalog.ts'
import { installChannelSlot } from '../capability/query.ts'
import { ONDEVICE_PROVIDER_ID } from './ondevice/ids.ts'
import { applyHostPlugin, unregisterHostPlugin } from '../capability/context.ts'
import { registerCatalogHostPlugin } from '../capability/hostUnitRegistration.ts'
import {
  hostPlugin as slmFacadePlugin,
  hostRegistration as slmFacadeRegistration,
} from '../../../plugins/slm-reply/web/host-units/slm-chat-facade.ts'
import {
  configSetsFromEffortBindings,
  emptyBindings,
  findDefaultConfigSetId,
  MEDIA_TIERS,
  TEXT_EFFORT_TIERS,
} from './configSets.ts'

const buildFlagKey = '__POCKET_CLOUD_BUILD__'

function minimalSettings(partial: Partial<ApiSettings> = {}): ApiSettings {
  const providers = partial.providers ?? [createByokProvider({ name: '测试 BYOK' })]
  const effortBindings = partial.effortBindings ?? {
    turbo: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
    standard: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
    siege: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
    uncapped: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
  }
  return {
    providers,
    effortBindings,
    configSets: partial.configSets ?? configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({ providers, effortBindings }),
    ...partial,
  }
}

describe('aiHubPurposeRows', () => {
  const g = globalThis as Record<string, unknown>

  afterEach(() => {
    delete g[buildFlagKey]
  })

  it('does not throw without a default config set and lists titled capabilities except chat', () => {
    const settings = minimalSettings({
      configSets: {
        orphan: {
          name: '无默认',
          isDefault: false,
          bindings: emptyBindings(),
        },
      },
    })
    const rows = aiHubPurposeRows(settings)
    assert.ok(rows.length > 0)
    assert.ok(!rows.some((r) => r.capability === 'chat'))
    assert.ok(rows.some((r) => r.capability === 'text'))
    for (const row of rows) {
      assert.equal(row.providerId, null)
      assert.equal(row.providerName, null)
      assert.equal(row.modelId, null)
    }
  })

  it('returns the bound provider name on the first tier', () => {
    const byok = createByokProvider({ name: 'My BYOK', apiKey: 'sk' })
    const effortBindings = {
      turbo: { providerId: byok.id, modelId: byok.models[0]!.id },
      standard: { providerId: byok.id, modelId: byok.models[0]!.id },
      siege: { providerId: byok.id, modelId: byok.models[0]!.id },
      uncapped: { providerId: byok.id, modelId: byok.models[0]!.id },
    }
    const settings = minimalSettings({
      providers: [byok],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
    })
    const text = aiHubPurposeRows(settings).find((r) => r.capability === 'text')
    assert.ok(text)
    assert.equal(text.providerId, byok.id)
    assert.equal(text.providerName, 'My BYOK')
    assert.equal(text.modelId, byok.models[0]!.id)
    assert.equal(text.unavailable, false)
  })

  it('marks official providers unavailable when official network is off', () => {
    delete g[buildFlagKey]
    const official = createOfficialProvider(['qwen-flash'])
    const effortBindings = {
      turbo: { providerId: official.id, modelId: 'qwen-flash' },
      standard: { providerId: official.id, modelId: 'qwen-flash' },
      siege: { providerId: official.id, modelId: 'qwen-flash' },
      uncapped: { providerId: official.id, modelId: 'qwen-flash' },
    }
    const settings = minimalSettings({
      providers: [official],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
    })
    const text = aiHubPurposeRows(settings).find((r) => r.capability === 'text')
    assert.ok(text)
    assert.equal(text.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(text.unavailable, true)

    g[buildFlagKey] = true
    const allowed = aiHubPurposeRows(settings).find((r) => r.capability === 'text')
    assert.ok(allowed)
    assert.equal(allowed.unavailable, false)
  })
})

describe('bindAiHubPurpose', () => {
  it('binds every text effort tier and leaves image_generation unbound', () => {
    const byok = createByokProvider({ name: 'Dialogue', apiKey: 'sk' })
    const modelId = 'gpt-image-custom'
    byok.models.push({
      id: modelId,
      label: 'Image',
      billingEnabled: true,
      billingMethod: 'cny_token',
      categories: ['image_generation'],
    })
    const effortBindings = {
      turbo: { providerId: byok.id, modelId: byok.models[0]!.id },
      standard: { providerId: byok.id, modelId: byok.models[0]!.id },
      siege: { providerId: byok.id, modelId: byok.models[0]!.id },
      uncapped: { providerId: byok.id, modelId: byok.models[0]!.id },
    }
    const settings = minimalSettings({
      providers: [byok],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
    })
    const targetModel = 'dialogue-only'
    byok.models.push({
      id: targetModel,
      label: 'Dialogue only',
      billingEnabled: true,
      billingMethod: 'cny_token',
      categories: ['language'],
    })
    const next = bindAiHubPurpose(settings, 'text', byok.id, targetModel)
    const setId = findDefaultConfigSetId(next.configSets)
    const bindings = next.configSets![setId]!.bindings!
    for (const tier of TEXT_EFFORT_TIERS) {
      assert.deepEqual(bindings.text?.[tier], {
        providerId: byok.id,
        modelId: targetModel,
      })
    }
    for (const tier of MEDIA_TIERS) {
      assert.equal(bindings.image_generation?.[tier], null)
    }
  })

  it('binds image_generation tiers and leaves text unbound', () => {
    const byok = createByokProvider({ name: 'BYOK', apiKey: 'sk' })
    const imageModel = 'dall-e-test'
    byok.models.push({
      id: imageModel,
      label: 'Image model',
      billingEnabled: true,
      billingMethod: 'cny_token',
      categories: ['image_generation'],
    })
    const dialogue = byok.models[0]!
    const effortBindings = {
      turbo: { providerId: byok.id, modelId: dialogue.id },
      standard: { providerId: byok.id, modelId: dialogue.id },
      siege: { providerId: byok.id, modelId: dialogue.id },
      uncapped: { providerId: byok.id, modelId: dialogue.id },
    }
    const configSets = configSetsFromEffortBindings(effortBindings)
    const setId = findDefaultConfigSetId(configSets)
    const clearedBindings = {
      ...emptyBindings(),
      ...(configSets[setId]!.bindings || {}),
    }
    for (const tier of TEXT_EFFORT_TIERS) {
      clearedBindings.text![tier] = null
    }
    configSets[setId]!.bindings = clearedBindings
    const settings = minimalSettings({
      providers: [byok],
      effortBindings,
      configSets,
    })
    const next = bindAiHubPurpose(settings, 'image_generation', byok.id, imageModel)
    const boundSetId = findDefaultConfigSetId(next.configSets)
    const bindings = next.configSets![boundSetId]!.bindings!
    for (const tier of MEDIA_TIERS) {
      assert.deepEqual(bindings.image_generation?.[tier], {
        providerId: byok.id,
        modelId: imageModel,
      })
    }
    for (const tier of TEXT_EFFORT_TIERS) {
      assert.equal(bindings.text?.[tier], null)
    }
  })

  it('returns settings unchanged when the default config set is missing', () => {
    const settings = minimalSettings({
      configSets: {
        orphan: {
          name: '无默认',
          isDefault: false,
          bindings: emptyBindings(),
        },
      },
    })
    const next = bindAiHubPurpose(
      settings,
      'text',
      settings.providers[0]!.id,
      settings.providers[0]!.models[0]!.id,
    )
    assert.deepEqual(next, settings)
  })
})

function sourceRow(
  kind: ListedAiSource['kind'],
  order: number,
): ListedAiSource {
  return {
    id: kind,
    pluginId: `${kind}-plugin`,
    kind,
    titleKey: `settings.ai.source.${kind}`,
    order,
  }
}

describe('aiHubSourceProviders', () => {
  it('includes official only when a pocket_official source is registered', () => {
    const official = createOfficialProvider(['qwen-flash'])
    const settings = minimalSettings({ providers: [official] })
    const none = aiHubSourceProviders(settings, [])
    assert.equal(none.length, 0)
    const withSource = aiHubSourceProviders(settings, [
      sourceRow('pocket_official', 10),
    ])
    assert.equal(withSource.length, 1)
    assert.equal(withSource[0]?.id, POCKET_OFFICIAL_PROVIDER_ID)
  })

  it('lists every BYOK provider only when a byok source is registered', () => {
    const a = createByokProvider({ name: 'A', apiKey: 'sk-a' })
    const b = createByokProvider({ name: 'B', apiKey: 'sk-b' })
    const settings = minimalSettings({ providers: [a, b] })
    assert.equal(aiHubSourceProviders(settings, []).length, 0)
    const listed = aiHubSourceProviders(settings, [sourceRow('byok', 20)])
    assert.equal(listed.length, 2)
    assert.deepEqual(
      listed.map((p) => p.id),
      [a.id, b.id],
    )
  })

  it('includes on-device only when an ondevice source is registered', () => {
    const ondevice = createOnDeviceProvider()
    const settings = minimalSettings({ providers: [ondevice] })
    assert.equal(aiHubSourceProviders(settings, []).length, 0)
    const listed = aiHubSourceProviders(settings, [sourceRow('ondevice', 30)])
    assert.equal(listed.length, 1)
    assert.equal(listed[0]?.id, ONDEVICE_PROVIDER_ID)
  })
})

describe('AI hub groups', () => {
  afterEach(() => {
    unregisterHostPlugin('slm-chat-facade')
  })

  it('puts chat models, then speech, then other capabilities, each once', () => {
    assert.deepEqual(
      AI_HUB_GROUPS.map((group) => group.id),
      ['dialogue', 'voice', 'ability'],
    )
    const capabilities = AI_HUB_GROUPS.flatMap((group) => group.capabilities)
    assert.equal(new Set(capabilities).size, capabilities.length)
    assert.deepEqual(
      AI_HUB_GROUPS.find((group) => group.id === 'dialogue')?.capabilities,
      ['text'],
    )
    assert.equal(capabilities.includes('slm'), false)
    assert.equal(capabilities.includes('speech_synthesis'), false)
    assert.equal(capabilities.includes('chat'), false)
    assert.equal(capabilities.includes('image_generation'), false)
    assert.equal(capabilities.includes('video_generation'), false)
    assert.equal(capabilities.includes('mesh_3d'), false)
  })

  it('omits slm from grouped rows when slm-reply is not registered', () => {
    const grouped = aiHubGroupedPurposeRows(aiHubPurposeRows(minimalSettings()))
    const capabilities = grouped.flatMap((group) =>
      group.rows.map((row) => row.capability),
    )
    assert.equal(capabilities.includes('slm'), false)
    const dialogue = grouped.find((group) => group.id === 'dialogue')
    assert.ok(dialogue)
    assert.deepEqual(
      dialogue!.rows.map((row) => row.capability),
      ['text'],
    )
  })

  it('places slm under dialogue when slm-chat-facade contributes hubGroup dialogue', () => {
    registerCatalogHostPlugin(slmFacadePlugin, slmFacadeRegistration)
    applyHostPlugin('slm-chat-facade')
    assert.equal(hubListedCapabilityIds().includes('slm'), true)
    const grouped = aiHubGroupedPurposeRows(aiHubPurposeRows(minimalSettings()))
    const dialogue = grouped.find((group) => group.id === 'dialogue')
    assert.ok(dialogue)
    assert.deepEqual(
      dialogue!.rows.map((row) => row.capability),
      ['text', 'slm'],
    )
  })

  it('keeps that order and drops empty groups', () => {
    const grouped = aiHubGroupedPurposeRows([
      {
        capability: 'image_generation',
        providerId: null,
        providerName: null,
        modelId: null,
        unavailable: false,
      },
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
      ['dialogue', 'ability'],
    )
    assert.deepEqual(
      grouped.map((group) => group.rows.map((row) => row.capability)),
      [['text'], ['image_generation']],
    )
  })
})

describe('AI purpose picker wiring', () => {
  it('opens a picker that writes the default config set', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const panel = readFileSync(join(here, '../../components/AiHubPanel.tsx'), 'utf8')
    assert.match(panel, /DialogueModelSettingsRow/)
    assert.doesNotMatch(panel, /onNavigate\('ai-purpose'/)
    assert.match(panel, /settings.ai.hub.defaults/)
    const row = readFileSync(join(here, '../../components/ai-settings/DialogueModelSettingsRow.tsx'), 'utf8')
    assert.match(row, /settingsModelOptions\(settings, row.capability/)
    assert.match(row, /<DialogueModelPickerSheet/)
    const picker = readFileSync(join(here, '../../components/ai-settings/DialogueModelPickerSheet.tsx'), 'utf8')
    assert.match(picker, /saveSettingsModel\(row.capability/)
    assert.match(picker, /row.providerId !== model.providerId/)
    assert.match(picker, /<SettingsChoiceRow/)
  })
})

describe('aiHubPurposeSetupTarget', () => {
  const byok = 'byok-primary'
  const official = POCKET_OFFICIAL_PROVIDER_ID

  it('keeps the current provider when that source is registered', () => {
    assert.equal(
      aiHubPurposeSetupTarget({
        currentProviderId: byok,
        officialChannelOpen: true,
        hasByokSource: true,
        primaryByokId: byok,
        allowedProviderIds: new Set([byok]),
      }),
      byok,
    )
  })

  it('opens BYOK when official is closed and BYOK is registered', () => {
    assert.equal(
      aiHubPurposeSetupTarget({
        currentProviderId: official,
        officialChannelOpen: false,
        hasByokSource: true,
        primaryByokId: byok,
        allowedProviderIds: new Set([official, byok]),
      }),
      byok,
    )
  })

  it('does not open an unregistered provider', () => {
    assert.equal(
      aiHubPurposeSetupTarget({
        currentProviderId: byok,
        officialChannelOpen: false,
        hasByokSource: false,
        primaryByokId: byok,
        allowedProviderIds: new Set([official]),
      }),
      undefined,
    )
    assert.equal(
      aiHubPurposeSetupTarget({
        currentProviderId: official,
        officialChannelOpen: false,
        hasByokSource: false,
        primaryByokId: byok,
        allowedProviderIds: new Set([official]),
      }),
      undefined,
    )
  })
})

describe('hubListedCapabilityIds and AiHubPanel single-provider guard', () => {
  it('omits slm when slm-reply plugin is not registered', () => {
    assert.equal(hubListedCapabilityIds().includes('slm'), false)
  })

  it('does not list image understanding as a separate hub purpose', () => {
    assert.equal(hubListedCapabilityIds().includes('visual_understanding'), false)
    assert.deepEqual(hubListedCapabilityIds(), ['text'])
    const grouped = aiHubGroupedPurposeRows(aiHubPurposeRows(minimalSettings()))
    assert.equal(
      grouped.some((group) =>
        group.rows.some((row) => row.capability === 'visual_understanding'),
      ),
      false,
    )
  })

  it('keeps multiple models from the same service and sends incomplete connections to setup', () => {
    const byok = createByokProvider({ id: 'a', name: 'A', apiKey: 'sample', models: ['alpha','beta'] })
    const empty = createByokProvider({ id: 'b', name: 'B', models: ['alpha'] })
    for (const p of [byok, empty]) {
      for (const m of p.models) m.categories = ['image_generation']
    }
    const settings = minimalSettings({ providers: [byok, empty] })
    const options = settingsModelOptions(settings, 'image_generation', [sourceRow('byok', 1)], String)
    assert.deepEqual(options.models.map((model) => model.modelId), ['alpha', 'beta'])
    assert.deepEqual(options.setup, ['b'])
    assert.deepEqual(settingsModelOptions(settings, 'image_generation', [], String).models, [])
    const row = { capability: 'image_generation' as const, providerId: 'a', modelId: 'beta', providerName: 'A', unavailable: false }
    assert.deepEqual(options.models.map((m) => sameSettingsModel(row, m)), [false, true])
    assert.equal(sameSettingsModel({ ...row, providerId: 'b' }, options.models[1]!), false)
  })
})

describe('saving an explicit settings model', () => {
  const model: SettingsModel = {
    source: 'official', modelId: 'alpha', label: 'Alpha',
    providerId: POCKET_OFFICIAL_PROVIDER_ID, catalogProviderId: 'catalog-provider',
  }
  it('shows the Studio standard tier and the effective source for legacy own-key priority', () => {
    const own = createByokProvider({ id: 'own', name: 'Own', apiKey: 'sample', models: ['custom'] })
    const legacy = minimalSettings({ providers: [createOfficialProvider(['alpha', 'fast']), own] })
    const sets = legacy.configSets!
    sets[findDefaultConfigSetId(sets)]!.bindings.text!.turbo = { providerId: model.providerId, modelId: 'fast' }
    const official = settingsPurposeRows(legacy, 'pocket_proxy')[0]!
    assert.ok(sameSettingsModel(official, model))
    const active = settingsPurposeRows(legacy, 'byok')[0]!
    assert.equal(active.providerId, 'own')
    assert.equal(sameSettingsModel(active, model), false)
    assert.equal(legacy.effortBindings.standard.providerId, model.providerId)
    assert.deepEqual(settingsModelOptions(legacy, 'speech_synthesis', [sourceRow('byok', 1)], String).models, [])
  })

  it('waits for official success and keeps the newest settings and chosen billing source', async (ctx) => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    ctx.after(() => installChannelSlot(null))
    const byok = createByokProvider({ name: 'A', apiKey: 'sample' })
    const settings = minimalSettings({ providers: [byok, createOfficialProvider(['alpha'])] })
    let latest = settings
    await saveSettingsModel('text', model, {
      putOfficial: async (body) => {
        assert.deepEqual(body.customBindings?.text?.standard, { providerId: 'catalog-provider', modelId: 'alpha' })
        latest = { ...settings, providers: [...settings.providers, createOnDeviceProvider()] }
      },
      read: () => latest,
      persist: (saved) => { latest = saved },
    })
    assert.equal(latest.providers.length, 3)
    assert.equal(latest.effortBindings.standard.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(effectiveAiTransport(latest, false, true, true), 'pocket_proxy')
    assert.equal(hostStandardChatModel(latest), 'alpha')
    const chat = { ...latest, capability: 'chat' as const }
    assert.equal(effectiveAiTransport(chat, false, true, true), 'byok')
    assert.equal(hostDialogueModel(chat), '')
    assert.equal(adoptOwnAiIfOfficialUnavailable(latest, { officialAvailable: false }), latest)
    const reopened = aiHubPurposeRows(JSON.parse(JSON.stringify(latest))).find((r) => r.capability === 'text')!
    assert.ok(sameSettingsModel(reopened, model))
    const own = bindAiHubPurpose(latest, 'text', byok.id, byok.models[0]!.id)
    assert.equal(effectiveAiTransport(own, true, true, true), 'byok')
  })

  it('sends the intended model for Studio and for an unqualified assistant request', async (ctx) => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    ctx.after(() => installChannelSlot(null))
    const byok = createByokProvider({ name: 'Demo', apiKey: 'sample', models: ['studio', 'assistant'] })
    const settings = bindAiHubPurpose(minimalSettings({ providers: [byok] }), 'text', byok.id, 'studio')
    settings.capability = 'text'
    const sets = settings.configSets!
    sets[findDefaultConfigSetId(sets)]!.bindings.chat = {
      standard: { providerId: byok.id, modelId: 'assistant' },
    }
    const requests: unknown[] = []
    ctx.mock.method(protocolWireById('chat_completions'), 'post', async ({ body, baseUrl }: ProtocolWirePostOptions) => {
      requests.push([body.capability, body.model, baseUrl])
      return { status: 200, text: JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' } }] }) }
    })
    await chatCompletions({ settings, messages: [], skipPrepare: true, capability: 'text' })
    await chatCompletions({ settings, messages: [], skipPrepare: true })
    assert.deepEqual(requests, [['text', 'studio', byok.baseUrl], ['chat', 'assistant', byok.baseUrl]])
  })

  it('keeps the original chat service across Studio switches regardless of provider order', async (ctx) => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    ctx.after(() => installChannelSlot(null))
    const original = createByokProvider({ id: 'assistant', name: 'A', apiKey: 'one', models: ['chat-a'], baseUrl: 'https://a.invalid' })
    original.kind = 'messages'
    const second = createByokProvider({ id: 'studio', name: 'B', apiKey: 'two', models: ['text-b'], baseUrl: 'https://b.invalid' })
    const calls: unknown[] = []
    for (const wire of ['messages', 'chat_completions']) {
      ctx.mock.method(protocolWireById(wire), 'post', async ({ body, baseUrl, apiKey }: ProtocolWirePostOptions) => {
        calls.push([wire, body.model, baseUrl, apiKey])
        return { status: 200, text: JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' } }] }) }
      })
    }
    const initial = minimalSettings({ providers: [original] })
    assert.ok(isChatNetworkReady(initial, false, false))
    for (const providers of [[original, second], [second, original]]) {
      const settings = { ...initial, providers: [...providers, createOfficialProvider(['alpha'])] }
      const studio = bindAiHubPurpose(settings, 'text', second.id, 'text-b')
      const cloud = bindAiHubPurpose(studio, 'text', model.providerId, model.modelId)
      await chatCompletions({ settings: studio, messages: [], capability: 'text', skipPrepare: true })
      for (const saved of [studio, cloud]) {
        const gateway = hostDialogueSettings(saved, false)
        assert.equal(hostDialogueModel(gateway), 'chat-a')
        assert.equal(buildTranslateOnlineBody(gateway, 'test').model, 'chat-a')
        assert.equal(gateway.baseUrl, 'https://a.invalid')
        assert.equal(gateway.apiKey, 'one')
        assert.equal(resolveByokHttpWire(gateway), 'messages')
        const chat = chatNetworkSettings(saved, true, false)
        await chatCompletions({ settings: chat, messages: [], skipPrepare: true })
        assert.equal(isChatNetworkReady({ ...saved, providers: [second] }, true, false), false)
      }
      assert.deepEqual(calls.splice(0), [
        ['chat_completions', 'text-b', 'https://b.invalid', 'two'],
        ['messages', 'chat-a', 'https://a.invalid', 'one'],
        ['messages', 'chat-a', 'https://a.invalid', 'one'],
      ])
    }
  })

  it('keeps captions on the visual connection even when the assistant uses another protocol', async (ctx) => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    ctx.after(() => installChannelSlot(null))
    const chat = createByokProvider({ id: 'chat', name: 'A', apiKey: 'one', models: ['dialogue'] })
    const vision = createByokProvider({ id: 'vision', name: 'B', apiKey: 'two', models: ['eyes'], baseUrl: 'https://b.invalid' })
    vision.kind = 'messages'
    vision.models[0]!.categories = ['language', 'visual_understanding']
    const settings = bindAiHubPurpose(minimalSettings({ providers: [chat, vision] }), 'text', chat.id, 'dialogue')
    const sets = settings.configSets!
    sets[findDefaultConfigSetId(sets)]!.bindings.visual_understanding = {
      standard: { providerId: vision.id, modelId: 'eyes' },
    }
    const calls: unknown[] = []
    for (const wire of ['messages', 'chat_completions']) {
      ctx.mock.method(protocolWireById(wire), 'post', async ({ body, baseUrl, apiKey }: ProtocolWirePostOptions) => {
        calls.push([wire, body.model, baseUrl, apiKey])
        return { status: 200, text: JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' } }] }) }
      })
    }
    await completeVisionCaption({
      settings: withResolvedModel(settings, 'standard', 'visual_understanding'),
      messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,AA==' } }] }],
    })
    assert.deepEqual(calls, [['messages', 'eyes', 'https://b.invalid', 'two']])
  })

  it('leaves the local selection alone on cloud rejection or missing key', async () => {
    const deps = {
      putOfficial: async () => { throw new Error('rejected') },
      read: () => minimalSettings(),
      persist: () => assert.fail('must not persist'),
    }
    await assert.rejects(saveSettingsModel('text', model, deps), /rejected/)
    await assert.rejects(saveSettingsModel('text', { ...model, source: 'byok' }, deps), /Missing model connection/)
  })
})
