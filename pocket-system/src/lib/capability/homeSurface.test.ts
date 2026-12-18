import { resolveHome } from './hostPluginState.ts'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  injectHostSpace,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
} from './context.ts'
import {
  isHomeInUseEditorialHeaderActive,
  resolveActiveHomeSurface,
} from './homeSurface.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import { saveHomePluginId } from '../hostHome.ts'
import {
  registerOfficialHostPlugins,
  resetOfficialHostPluginFlagForTests,
} from './plugins/registerOfficial.ts'
import { reconcileHostPlugins } from './reconcile.ts'
import {
  isHostPluginUserEnabled,
  resetHostPluginPrefsForTests,
  setHostPluginUserEnabled,
} from './hostPluginPrefs.ts'
import type { HostRuntimeInput } from './context.ts'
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

describe('homeSurface', () => {
  it('routes iframe preset only when ui.home inject says iframe', () => {
    registerHostPlugin({
      resolveState: resolveHome,
      id: 'home-v2',
      kind: 'home',
      space: HOST_SPACES.uiHome,
      provides: [HOST_SPACES.uiHome],
      requires: [],
      layer: 'L0',
      titleKey: 'a',
      summaryKey: 'a',
      apply: (ctx) => {
        ctx.provide(HOST_SPACES.uiHome, {
          id: 'home-v2',
          kind: 'iframe',
          presetId: 'home-v2',
        })
      },
    })
    applyHostPlugin('home-v2')
    saveHomePluginId('home-in-use')
    const surface = resolveActiveHomeSurface()
    assert.equal(surface.kind, 'iframe')
    if (surface.kind === 'iframe') assert.equal(surface.presetId, 'home-v2')
  })

  it('does not apply editorial header when preset home is active', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input({ activeHomePluginId: 'home-v3' }))
    assert.equal(resolveActiveHomeSurface().kind, 'iframe')
    assert.equal(isHomeInUseEditorialHeaderActive(), false)
    assert.equal(injectHostSpace(HOST_SPACES.uiHomeHeader), undefined)
  })

  it('applies editorial header only for home-in-use when toggled on', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input({ activeHomePluginId: 'home-in-use' }))
    assert.equal(resolveActiveHomeSurface().kind, 'react')
    assert.equal(isHomeInUseEditorialHeaderActive(), false)
    setHostPluginUserEnabled('home-in-use-editorial-header', true)
    reconcileHostPlugins(input({ activeHomePluginId: 'home-in-use' }))
    assert.equal(isHomeInUseEditorialHeaderActive(), true)
  })
})
