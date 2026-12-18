import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  buildHostPluginCatalogSections,
  buildHostPluginManageCatalog,
  hostPluginManageRowsByGroup,
} from './hostPluginCatalog.ts'
import { isHostPluginApplied } from './context.ts'
import {
  isHostPluginUserEnabled,
  resetHostPluginPrefsForTests,
  setHostPluginUserEnabled,
} from './hostPluginPrefs.ts'
import { reconcileHostPlugins } from './reconcile.ts'
import type { HostRuntimeInput } from './context.ts'
import {
  registerOfficialHostPlugins,
  resetOfficialHostPluginFlagForTests,
} from './plugins/registerOfficial.ts'
import { resetHostPluginRuntimeForTests } from './context.ts'
import { resetSlotBackendsForTests } from './slots.ts'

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

describe('hostPluginCatalog', () => {
  it('lists all registered official plugins with metadata groups', () => {
    registerOfficialHostPlugins()
    const rows = buildHostPluginManageCatalog(input())
    assert.ok(rows.length > 20)
    const sections = buildHostPluginCatalogSections(rows)
    assert.ok(sections.some((s) => s.groupId === 'core'))
    assert.ok(sections.some((s) => s.groupId === 'shell'))
    const byGroup = hostPluginManageRowsByGroup(rows)
    assert.ok((byGroup.get('core')?.length ?? 0) >= 3)
    assert.ok(!rows.some((r) => r.id === 'weixin-clawbot'))
  })

  it('marks workbench tab disabled when user toggle off', () => {
    registerOfficialHostPlugins()
    setHostPluginUserEnabled('tab-app-workbench', false)
    const row = buildHostPluginManageCatalog(input()).find(
      (r) => r.id === 'tab-app-workbench',
    )
    assert.equal(row?.runtimeStatus, 'disabled')
    assert.equal(row?.manageMode, 'toggle')
    assert.equal(row?.parentId, 'shell-tabs')
    assert.ok(row?.hostImpact.some((i) => i.kind === 'shellTab'))
  })

  it('reflects applied runtime for core plugins after reconcile', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const agent = buildHostPluginManageCatalog(input()).find(
      (r) => r.id === 'agent-official',
    )
    assert.equal(agent?.runtimeStatus, 'applied')
    assert.ok(isHostPluginApplied('agent-official'))
    assert.ok(agent?.hostImpact.some((i) => i.kind === 'slot'))
    assert.ok(isHostPluginApplied('speech-asr-facade'))
    assert.ok(isHostPluginApplied('speech-tts-facade'))
    assert.ok(isHostPluginApplied('cloud-api-facade'))
    assert.ok(isHostPluginApplied('companion-page'))
    assert.ok(isHostPluginApplied('quick-commands'))
    assert.ok(isHostPluginApplied('agent-companion'))
    assert.ok(isHostPluginApplied('harness-pack-coding'))
    assert.ok(isHostPluginApplied('harness-pack-app'))
    assert.equal(
      buildHostPluginManageCatalog(input()).find((r) => r.id === 'mascot-bun'),
      undefined,
    )
    assert.equal(
      buildHostPluginManageCatalog(input()).find(
        (r) => r.id === 'mascot-switcher-recents',
      ),
      undefined,
    )
    const asrFacade = buildHostPluginManageCatalog(input()).find(
      (r) => r.id === 'speech-asr-facade',
    )
    assert.equal(asrFacade?.runtimeStatus, 'applied')
    assert.equal(asrFacade?.slot?.role, 'facade')
  })

  it('omits host modules from the manage catalog when geek preview is off', () => {
    const originalWindow = globalThis.window
    const originalLocalStorage = globalThis.localStorage
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { __sepzokDistribution: 'geek' },
    })
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem() {
          return null
        },
        setItem() {},
        removeItem() {},
      },
    })
    try {
      registerOfficialHostPlugins()
      const ids = buildHostPluginManageCatalog(input()).map((r) => r.id)
      assert.equal(ids.includes('module-p3d'), false)
      assert.equal(ids.includes('module-play'), false)
      assert.equal(ids.includes('module-draw'), false)
      assert.equal(ids.includes('module-voxel'), false)
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      })
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: originalLocalStorage,
      })
    }
  })
})
