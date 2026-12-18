import assert from 'node:assert/strict'
import { itAssembled } from './testAssembly.test.ts'
import { afterEach, describe, it } from 'node:test'
import {
  buildHostPluginCatalogSections,
  buildHostPluginManageCatalog,
} from './hostPluginCatalog.ts'
import './hostPlugins.assembled.ts'
import {
  catalogMetaForPluginId,
  resolveHostPluginCatalogMeta,
} from './hostPluginMeta.ts'
import { SPEECH_PACK_ROWS } from '../speech/ondevice/packs.generated.ts'
import type { HostPluginDefinition } from './context.ts'
import { resetHostPluginRuntimeForTests } from './context.ts'
import {
  registerOfficialHostPlugins,
  resetOfficialHostPluginFlagForTests,
} from './plugins/registerOfficial.ts'
import { resetSlotBackendsForTests } from './slots.ts'
import {
  isHostPluginUserEnabled,
  resetHostPluginPrefsForTests,
} from './hostPluginPrefs.ts'
import type { HostRuntimeInput } from './context.ts'

function input(partial: Partial<HostRuntimeInput> = {}): HostRuntimeInput {
  return {
    fiberState: () => undefined,
    aiTransport: 'byok',
    hasLocalLlmKey: true,
    cloudEnabled: false,
    hasCloudSession: false,
    p3dGranted: false,
    drawGranted: false,
    connections: [],
    activeHomePluginId: 'home-in-use',
    activeSkinId: 'plain',
    activeStudioChromeId: 'studio-chrome-mascot',
    speechAsrPluginId: 'speech-asr',
    speechTtsPluginId: 'speech-tts',
    installedSpeechPackIds: [],
    installedLlmModelIds: [],
    isHostPluginUserEnabled,
    ...partial,
  }
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  resetOfficialHostPluginFlagForTests()
  resetHostPluginPrefsForTests()
})

describe('hostPluginMeta', () => {
  it('merges official map, plugin.catalog, and inference', () => {
    const plugin = {
      id: 'custom-llm',
      kind: 'llm-provider',
      space: 'llm.chat',
      provides: [],
      requires: [],
      layer: 'L1',
      titleKey: 'a',
      summaryKey: 'a',
      catalog: {
        groupId: 'custom-ai',
        groupOrder: 5,
        parentId: 'llm-chat-facade',
        dependsOn: ['llm-chat-facade'],
        tier: 'primary',
      },
    } as HostPluginDefinition
    const meta = resolveHostPluginCatalogMeta(plugin)
    assert.equal(meta.groupId, 'custom-ai')
    assert.equal(meta.parentId, 'llm-chat-facade')
    assert.deepEqual(meta.dependsOn, ['llm-chat-facade'])
  })

  it('uses official catalog for llm backends under facade', () => {
    const meta = catalogMetaForPluginId('llm-local')
    assert.equal(meta.parentId, 'llm-chat-facade')
    assert.equal(meta.groupId, 'core')
  })

  it('keeps on-device short reply under the SLM facade, not the LLM facade', () => {
    const facade = catalogMetaForPluginId('slm-chat-facade')
    assert.equal(facade.groupId, 'slm')
    const od = catalogMetaForPluginId('llm-ondevice-llamacpp')
    assert.equal(od.parentId, 'slm-chat-facade')
    assert.equal(od.groupId, 'slm')
  })

  it('uses official catalog for cloud backends under the cloud facade', () => {
    const facade = catalogMetaForPluginId('cloud-api-facade')
    assert.equal(facade.groupId, 'ai')
    const official = catalogMetaForPluginId('cloud-official')
    assert.equal(official.parentId, 'cloud-api-facade')
    assert.deepEqual(official.dependsOn, ['cloud-api-facade'])
    const selfhost = catalogMetaForPluginId('cloud-selfhost')
    assert.equal(selfhost.parentId, 'cloud-api-facade')
    const account = catalogMetaForPluginId('account')
    assert.equal(account.parentId, 'cloud-api-facade')
    assert.deepEqual(account.dependsOn, ['cloud-api-facade'])
  })

  it('uses official catalog for speech backends under facades', () => {
    const asr = catalogMetaForPluginId('speech-asr')
    assert.equal(asr.parentId, 'speech-asr-facade')
    assert.equal(asr.groupId, 'speech')
    const zh = catalogMetaForPluginId('speech-asr-ondevice-zh')
    assert.equal(zh.parentId, 'speech-asr-facade')
    const xiaoya = catalogMetaForPluginId('speech-tts-ondevice-xiaoya')
    assert.equal(xiaoya.parentId, 'speech-tts-facade')
    for (const kind of ['asr', 'tts'] as const) {
      const parentId = kind === 'asr' ? 'speech-asr-facade' : 'speech-tts-facade'
      const firstOrder = kind === 'asr' ? 21 : 32
      SPEECH_PACK_ROWS.filter((row) => row.kind === kind).forEach((row, index) => {
        const meta = catalogMetaForPluginId(row.id)
        assert.equal(meta.parentId, parentId)
        assert.equal(meta.order, firstOrder + index)
        assert.equal(meta.tier, 'variant')
        assert.equal(meta.settingsPage, 'speech')
      })
    }
    const pinyin = catalogMetaForPluginId('ime-pinyin')
    assert.equal(pinyin.parentId, 'speech-ime')
    assert.deepEqual(pinyin.dependsOn, ['speech-ime'])
    assert.equal(pinyin.settingsPage, 'keyboard')
  })

  it('sends on-device image plugins to the modules catalog', () => {
    const facade = catalogMetaForPluginId('image-ondevice-facade')
    const engine = catalogMetaForPluginId('image-ondevice-sdcpp')
    assert.equal(facade.settingsPage, 'modules')
    assert.equal(engine.settingsPage, 'modules')
  })

  it('sends on-device ocr plugins to the modules catalog', () => {
    const facade = catalogMetaForPluginId('ocr-ondevice-facade')
    const engine = catalogMetaForPluginId('ocr-ondevice-rapid')
    assert.equal(facade.settingsPage, 'modules')
    assert.equal(engine.settingsPage, 'modules')
  })

  it('sends on-device detect plugins to the modules catalog', () => {
    const facade = catalogMetaForPluginId('detect-ondevice-facade')
    const engine = catalogMetaForPluginId('detect-ondevice-ort')
    const decisionFacade = catalogMetaForPluginId('decision-ondevice-facade')
    const decisionEngine = catalogMetaForPluginId('decision-ondevice-ort')
    assert.ok(decisionFacade)
    assert.ok(decisionEngine)
    assert.equal(decisionEngine?.parentId, 'decision-ondevice-facade')
    assert.equal(facade.settingsPage, 'modules')
    assert.equal(engine.settingsPage, 'modules')
  })
})

describe('hostPluginCatalog sections', () => {
  itAssembled('builds grouped hierarchical sections from metadata', () => {
    const previous = (globalThis as { window?: unknown }).window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        __sepzokShipping: {
          profileId: 'android-oss-x-sideload',
          capabilities: {} as Record<string, string>,
        },
      },
    })
    try {
    registerOfficialHostPlugins()
    const offSections = buildHostPluginCatalogSections(buildHostPluginManageCatalog(input()))
    const offAsr = offSections
      .find((s) => s.groupId === 'speech')
      ?.roots.find((n) => n.row.id === 'speech-asr-facade')
    assert.ok(offAsr)
    assert.equal(
      offAsr.children.some((n) => n.row.id === 'speech-asr-ondevice-zh'),
      false,
    )
    resetHostPluginRuntimeForTests()
    resetOfficialHostPluginFlagForTests()
    ;(
      globalThis as unknown as {
        window: { __sepzokShipping: { capabilities: Record<string, string> } }
      }
    ).window.__sepzokShipping.capabilities = { 'ondevice.speech': 'on' }
    registerOfficialHostPlugins()
    const rows = buildHostPluginManageCatalog(input())
    const sections = buildHostPluginCatalogSections(rows)
    assert.ok(sections.length >= 5)
    const core = sections.find((s) => s.groupId === 'core')
    assert.ok(core)
    const facade = core!.roots.find((n) => n.row.id === 'llm-chat-facade')
    assert.ok(facade)
    const local = facade!.children.find((n) => n.row.id === 'llm-local')
    assert.ok(local)
    assert.ok(!facade!.children.some((n) => n.row.id === 'llm-ondevice-llamacpp'))
    const slm = sections.find((s) => s.groupId === 'slm')
    assert.ok(slm)
    const slmFacade = slm!.roots.find((n) => n.row.id === 'slm-chat-facade')
    assert.ok(slmFacade)
    assert.ok(
      slmFacade!.children.some((n) => n.row.id === 'llm-ondevice-llamacpp'),
    )
    const speech = sections.find((s) => s.groupId === 'speech')
    assert.ok(speech)
    const ai = sections.find((s) => s.groupId === 'ai')
    assert.ok(ai)
    const cloudFacade = ai!.roots.find((n) => n.row.id === 'cloud-api-facade')
    assert.ok(cloudFacade)
    assert.ok(cloudFacade!.children.some((n) => n.row.id === 'cloud-official'))
    assert.ok(cloudFacade!.children.some((n) => n.row.id === 'cloud-selfhost'))
    const asrFacade = speech!.roots.find((n) => n.row.id === 'speech-asr-facade')
    assert.ok(asrFacade)
    assert.ok(asrFacade!.children.some((n) => n.row.id === 'speech-asr'))
    assert.ok(
      asrFacade!.children.some((n) => n.row.id === 'speech-asr-ondevice-zh'),
    )
    const ime = speech!.roots.find((n) => n.row.id === 'speech-ime')
    assert.ok(ime)
    assert.ok(ime!.children.some((n) => n.row.id === 'ime-pinyin'))
    const shell = sections.find((s) => s.groupId === 'shell')
    assert.ok(shell)
    const tabsRoot = shell!.roots.find((n) => n.row.id === 'shell-tabs')
    assert.ok(tabsRoot)
    assert.ok(tabsRoot!.children.some((n) => n.row.id === 'tab-home'))
    const capability = sections.find((s) => s.groupId === 'capability')
    assert.ok(capability)
    assert.ok(!capability!.roots.some((n) => n.row.id === 'weixin-clawbot'))
    } finally {
      if (previous === undefined) delete (globalThis as { window?: unknown }).window
      else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: previous,
        })
      }
    }
  })
})

describe('module-draw catalog metadata ships with the unit', () => {
  it('keeps the settings catalog fields unchanged after the move', async () => {
    const { hostPlugin, hostRegistration } = await import(
      '../../../plugins/module-draw/web/host-units/module-draw.ts'
    )
    const meta = resolveHostPluginCatalogMeta({
      ...hostPlugin,
      catalog: catalogMetaForPluginId(hostPlugin.id, hostRegistration.catalog),
    } as HostPluginDefinition)
    assert.deepEqual(
      {
        groupId: meta.groupId,
        groupOrder: meta.groupOrder,
        order: meta.order,
        manageMode: meta.manageMode,
        tier: meta.tier,
        settingsPage: meta.settingsPage,
        dependsOn: meta.dependsOn,
        groupTitleKey: meta.groupTitleKey,
      },
      {
        groupId: 'capability',
        groupOrder: 45,
        order: 70,
        manageMode: 'conditional',
        tier: 'primary',
        settingsPage: 'appAccess',
        dependsOn: ['llm-chat-facade'],
        groupTitleKey: 'settings.hostPlugins.group.capability',
      },
    )
  })
})
