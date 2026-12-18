import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import type { ApiSettings } from '../../types.ts'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  ONDEVICE_PROVIDER_ID,
  projectLegacyFields,
} from '../llm/aiProviders.ts'
import { configSetsFromEffortBindings } from '../llm/configSets.ts'
import {
  applyLocalDialogueBinding,
  applyLocalSlotBinding,
} from '../llm/slotPrefs.ts'
import {
  ONDEVICE_MODEL_MINICPM5_2B_ID,
  ONDEVICE_MODEL_QWEN35_4B_ID,
} from '../llm/ondevice/ids.ts'
import {
  usesOfficialStudioWriter,
  canStudioCreateWhileOffline,
  hasLocalAppStudioModel,
  pickOfflineAppStudioModel,
  resolveAppStudioRunSettings,
  settingsForLocalAppCreate,
  studioAppComposerAllowsInput,
  studioGenerationBlockReason,
} from './createOffline.ts'
import { adoptOwnAiIfOfficialUnavailable } from '../llm/officialCatalog.ts'

function officialSettings(): ApiSettings {
  const official = createOfficialProvider(['fixture-official'])
  const ondevice = createOnDeviceProvider()
  const effortBindings = {
    turbo: { providerId: official.id, modelId: official.models[0]!.id },
    standard: { providerId: official.id, modelId: official.models[0]!.id },
    siege: { providerId: official.id, modelId: official.models[0]!.id },
    uncapped: { providerId: official.id, modelId: official.models[0]!.id },
  }
  return {
    providers: [official, ondevice],
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({
      providers: [official, ondevice],
      effortBindings,
    }),
  }
}

function byokSettings(): ApiSettings {
  const byok = createByokProvider({ apiKey: 'sk-test' })
  const ondevice = createOnDeviceProvider()
  const effortBindings = {
    turbo: { providerId: byok.id, modelId: byok.models[0]!.id },
    standard: { providerId: byok.id, modelId: byok.models[0]!.id },
    siege: { providerId: byok.id, modelId: byok.models[0]!.id },
    uncapped: { providerId: byok.id, modelId: byok.models[0]!.id },
  }
  return {
    providers: [byok, ondevice],
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({
      providers: [byok, ondevice],
      effortBindings,
    }),
  }
}

function minicpmWrite(): ApiSettings {
  return applyLocalSlotBinding(officialSettings(), 'text', 'standard', {
    providerId: ONDEVICE_PROVIDER_ID,
    modelId: ONDEVICE_MODEL_MINICPM5_2B_ID,
  })
}

const engine = {
  canUseOnDevice: true,
  installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
} as const

describe('createOffline', () => {
  before(() => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
  })
  after(() => {
    installChannelSlot(null)
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
  })

  it('does not keep a BYOK writer when ai.byok is off', () => {
    installChannelSlot(null)
    try {
      const keyed = resolveAppStudioRunSettings(byokSettings(), 'standard', engine)
      assert.equal(keyed.ok, true)
      if (keyed.ok) assert.equal(keyed.settings.aiTransport, 'ondevice')
    } finally {
      installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    }
  })

  it('picks MiniCPM for app create and ignores page-studio Qwen', () => {
    assert.equal(
      pickOfflineAppStudioModel([
        ONDEVICE_MODEL_QWEN35_4B_ID,
        ONDEVICE_MODEL_MINICPM5_2B_ID,
      ]),
      ONDEVICE_MODEL_MINICPM5_2B_ID,
    )
    assert.equal(pickOfflineAppStudioModel([ONDEVICE_MODEL_QWEN35_4B_ID]), '')
    assert.equal(hasLocalAppStudioModel({ ...engine }), true)
    assert.equal(
      hasLocalAppStudioModel({
        canUseOnDevice: true,
        installedModelIds: [ONDEVICE_MODEL_QWEN35_4B_ID],
      }),
      false,
    )
    assert.equal(
      hasLocalAppStudioModel({
        canUseOnDevice: false,
        installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
      }),
      false,
    )
  })

  it('allows the composer when offline if MiniCPM is installed or already the write model', () => {
    assert.equal(
      studioAppComposerAllowsInput({
        settings: officialSettings(),
        writeTier: 'standard',
        online: true,
        canUseOnDevice: false,
        installedModelIds: [],
      }),
      false,
    )
    assert.equal(
      studioAppComposerAllowsInput({
        settings: officialSettings(),
        writeTier: 'standard',
        online: false,
        canUseOnDevice: true,
        installedModelIds: [],
      }),
      false,
    )
    assert.equal(
      studioAppComposerAllowsInput({
        settings: byokSettings(),
        writeTier: 'standard',
        online: false,
        canUseOnDevice: false,
        installedModelIds: [],
      }),
      true,
    )
    assert.equal(
      canStudioCreateWhileOffline({
        settings: officialSettings(),
        writeTier: 'standard',
        ...engine,
      }),
      true,
    )
    assert.equal(
      canStudioCreateWhileOffline({
        settings: minicpmWrite(),
        writeTier: 'standard',
        canUseOnDevice: true,
        installedModelIds: [],
      }),
      true,
    )
  })

  it('leaves a live online official writer alone, and a keyed BYOK writer alone', () => {
    const official = officialSettings()
    assert.equal(
      settingsForLocalAppCreate({
        settings: official,
        writeTier: 'standard',
        online: true,
        ...engine,
      }),
      null,
    )
    assert.equal(
      settingsForLocalAppCreate({
        settings: official,
        writeTier: 'standard',
        online: false,
        ...engine,
      })?.model,
      ONDEVICE_MODEL_MINICPM5_2B_ID,
    )
    assert.equal(
      settingsForLocalAppCreate({
        settings: official,
        writeTier: 'standard',
        online: true,
        force: true,
        ...engine,
      })?.model,
      ONDEVICE_MODEL_MINICPM5_2B_ID,
    )
    assert.equal(
      settingsForLocalAppCreate({
        settings: byokSettings(),
        writeTier: 'standard',
        online: false,
        force: true,
        ...engine,
      }),
      null,
    )
    const write = settingsForLocalAppCreate({
      settings: minicpmWrite(),
      writeTier: 'standard',
      online: true,
      ...engine,
    })
    assert.equal(write?.model, ONDEVICE_MODEL_MINICPM5_2B_ID)
  })

  it('keeps the write-tier network writer and refuses an empty BYOK key', () => {
    const keyed = resolveAppStudioRunSettings(byokSettings(), 'standard', engine)
    assert.equal(keyed.ok, true)
    if (keyed.ok) assert.equal(keyed.settings.aiTransport, 'byok')

    const emptyByok = createByokProvider({})
    const official = createOfficialProvider(['fixture-official'])
    const ondevice = createOnDeviceProvider()
    const mixedBindings = {
      turbo: { providerId: emptyByok.id, modelId: emptyByok.models[0]!.id },
      standard: { providerId: official.id, modelId: official.models[0]!.id },
      siege: { providerId: official.id, modelId: official.models[0]!.id },
      uncapped: { providerId: official.id, modelId: official.models[0]!.id },
    }
    const mixed: ApiSettings = {
      providers: [official, emptyByok, ondevice],
      effortBindings: mixedBindings,
      configSets: configSetsFromEffortBindings(mixedBindings),
      ...projectLegacyFields({
        providers: [official, emptyByok, ondevice],
        effortBindings: mixedBindings,
      }),
    }
    const guest = { preferOfficial: false, officialAvailable: true, hasCloudSession: false }
    assert.equal(studioGenerationBlockReason(mixed, 'turbo', guest), 'need-login')
    assert.equal(usesOfficialStudioWriter(mixed, 'turbo', guest), false)
    assert.equal(usesOfficialStudioWriter(mixed, 'turbo', { ...guest, hasCloudSession: true }), true)
    const emptyWrite = resolveAppStudioRunSettings(mixed, 'turbo', engine)
    assert.deepEqual(emptyWrite, { ok: false, reason: 'need-key' })
    const afterPick = applyLocalDialogueBinding(mixed, {
      providerId: emptyByok.id,
      modelId: emptyByok.models[0]!.id,
    })
    assert.deepEqual(
      resolveAppStudioRunSettings(afterPick, 'standard', engine),
      { ok: false, reason: 'need-key' },
    )
    const officialWrite = resolveAppStudioRunSettings(mixed, 'standard', engine)
    assert.equal(officialWrite.ok, true)
    if (officialWrite.ok) {
      assert.equal(officialWrite.settings.model, ONDEVICE_MODEL_MINICPM5_2B_ID)
    }

    const ondeviceRun = resolveAppStudioRunSettings(minicpmWrite(), 'standard', engine)
    assert.equal(ondeviceRun.ok, true)
    if (ondeviceRun.ok) {
      assert.equal(ondeviceRun.settings.model, ONDEVICE_MODEL_MINICPM5_2B_ID)
    }
  })

  it('blocks unsigned official as need-login, not need-key', () => {
    const official = officialSettings()
    assert.deepEqual(
      resolveAppStudioRunSettings(official, 'standard', {
        canUseOnDevice: false,
        installedModelIds: [],
        preferOfficial: true,
        hasCloudSession: false,
        officialAvailable: true,
      }),
      { ok: false, reason: 'need-login' },
    )
    assert.equal(
      studioGenerationBlockReason(official, 'standard', {
        canUseOnDevice: false,
        installedModelIds: [],
        preferOfficial: true,
        hasCloudSession: false,
        officialAvailable: true,
      }),
      'need-login',
    )
    assert.equal(
      studioGenerationBlockReason(official, 'standard', {
        canUseOnDevice: false,
        installedModelIds: [],
        preferOfficial: true,
        hasCloudSession: true,
        officialAvailable: true,
      }),
      null,
    )
    const emptyByok = createByokProvider({})
    const ondevice = createOnDeviceProvider()
    const bindings = {
      turbo: { providerId: emptyByok.id, modelId: emptyByok.models[0]!.id },
      standard: { providerId: emptyByok.id, modelId: emptyByok.models[0]!.id },
      siege: { providerId: emptyByok.id, modelId: emptyByok.models[0]!.id },
      uncapped: { providerId: emptyByok.id, modelId: emptyByok.models[0]!.id },
    }
    const empty: ApiSettings = {
      providers: [emptyByok, ondevice],
      effortBindings: bindings,
      configSets: configSetsFromEffortBindings(bindings),
      ...projectLegacyFields({
        providers: [emptyByok, ondevice],
        effortBindings: bindings,
      }),
    }
    for (const hasCloudSession of [false, true]) {
      assert.equal(studioGenerationBlockReason(empty, 'standard', {
        canUseOnDevice: false, preferOfficial: false, hasCloudSession,
        officialAvailable: true,
      }), hasCloudSession ? 'need-key' : 'need-login')
    }
    assert.equal(
      studioGenerationBlockReason(empty, 'standard', {
        canUseOnDevice: false,
        installedModelIds: [],
        preferOfficial: false,
        hasCloudSession: false,
        officialAvailable: false,
      }),
      'need-key',
    )
  })

  it('does not keep pocket_proxy when the compile flag is missing', () => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
    try {
      assert.deepEqual(
        resolveAppStudioRunSettings(officialSettings(), 'standard', {
          canUseOnDevice: false,
          installedModelIds: [],
          preferOfficial: true,
          officialAvailable: true,
          hasCloudSession: true,
        }),
        { ok: false, reason: 'need-key' },
      )
    } finally {
      ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
    }
  })

  it('keeps official under own-first when signed in and no own key', () => {
    const official = officialSettings()
    const kept = resolveAppStudioRunSettings(official, 'standard', {
      canUseOnDevice: false,
      installedModelIds: [],
      preferOfficial: false,
      officialAvailable: true,
    })
    assert.equal(kept.ok, true)
    if (kept.ok) {
      assert.equal(kept.settings.aiTransport, 'pocket_proxy')
      assert.notEqual(kept.settings.model, ONDEVICE_MODEL_MINICPM5_2B_ID)
    }
    assert.deepEqual(
      resolveAppStudioRunSettings(official, 'standard', {
        canUseOnDevice: false,
        installedModelIds: [],
        preferOfficial: false,
        officialAvailable: false,
      }),
      { ok: false, reason: 'need-key' },
    )
  })

  it('uses a keyed own provider instead of leftover official bindings', () => {
    const byok = createByokProvider({ apiKey: 'sk-test' })
    const official = createOfficialProvider(['fixture-official'])
    const ondevice = createOnDeviceProvider()
    const leftover = {
      turbo: { providerId: official.id, modelId: official.models[0]!.id },
      standard: { providerId: official.id, modelId: official.models[0]!.id },
      siege: { providerId: official.id, modelId: official.models[0]!.id },
      uncapped: { providerId: official.id, modelId: official.models[0]!.id },
    }
    const settings: ApiSettings = {
      providers: [official, byok, ondevice],
      effortBindings: leftover,
      configSets: configSetsFromEffortBindings(leftover),
      ...projectLegacyFields({
        providers: [official, byok, ondevice],
        effortBindings: leftover,
      }),
    }
    const rebound = resolveAppStudioRunSettings(settings, 'standard', {
      ...engine,
      preferOfficial: false,
      officialAvailable: true,
    })
    assert.equal(rebound.ok, true)
    if (rebound.ok) {
      assert.equal(rebound.settings.aiTransport, 'byok')
      assert.equal(rebound.settings.apiKey, 'sk-test')
    }
    const adopted = adoptOwnAiIfOfficialUnavailable(settings, {
      officialAvailable: false,
    })
    const run = resolveAppStudioRunSettings(adopted, 'standard', engine)
    assert.equal(run.ok, true)
    if (run.ok) {
      assert.equal(run.settings.aiTransport, 'byok')
      assert.equal(run.settings.apiKey, 'sk-test')
      assert.equal(run.settings.baseUrl.startsWith('https://api.deepseek.com'), true)
      assert.equal(run.settings.baseUrl.includes('/v1/llm'), false)
      assert.notEqual(run.settings.model, ONDEVICE_MODEL_MINICPM5_2B_ID)
    }
    assert.equal(
      settingsForLocalAppCreate({
        settings: adopted,
        writeTier: 'standard',
        online: false,
        ...engine,
      }),
      null,
    )
  })
})
