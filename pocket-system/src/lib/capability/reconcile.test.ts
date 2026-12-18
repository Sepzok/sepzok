import { resolveFiber, resolveHome } from './hostPluginState.ts'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
  type HostRuntimeInput,
} from './context.ts'
import {
  computeDesiredHostPlugins,
  computePluginBlockingReason,
} from './reconcile.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import { resetHostPluginPrefsForTests } from './hostPluginPrefs.ts'
import { resetLightAppInstanceForTests } from './lightAppInstance.ts'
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
    isHostPluginUserEnabled: () => true,
    ...partial,
  }
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  resetHostPluginPrefsForTests()
  resetLightAppInstanceForTests()
})

describe('reconcile', () => {
  it('respects hostUserToggle when computing desired', () => {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'toggle-off-demo',
      kind: 'shell-tab',
      space: HOST_SPACES.uiTabApp,
      provides: [HOST_SPACES.uiTabApp],
      requires: [],
      layer: 'L0',
      titleKey: 'a',
      summaryKey: 'a',
      hostUserToggle: { defaultEnabled: false },
      ready: () => true,
    })
    const desired = computeDesiredHostPlugins(
      input({ isHostPluginUserEnabled: () => false }),
    )
    assert.equal(desired.has('toggle-off-demo'), false)
    const reason = computePluginBlockingReason(
      {
        id: 'toggle-off-demo',
        kind: 'shell-tab',
        space: HOST_SPACES.uiTabApp,
        provides: [HOST_SPACES.uiTabApp],
        requires: [],
        layer: 'L0',
        titleKey: 'a',
        summaryKey: 'a',
        hostUserToggle: { defaultEnabled: false },
        ready: () => true,
        resolveState: resolveFiber,
      },
      input({ isHostPluginUserEnabled: () => false }),
      desired,
    )
    assert.deepEqual(reason, { kind: 'toggle_off' })
  })

  it('uses exclusivePriority over plugin id for exclusive spaces', () => {
    registerHostPlugin({
      resolveState: resolveHome,
      id: 'home-aaa',
      kind: 'home',
      space: HOST_SPACES.uiHome,
      provides: [HOST_SPACES.uiHome],
      requires: [],
      layer: 'L0',
      titleKey: 'a',
      summaryKey: 'a',
      catalog: { groupId: 'ui', exclusivePriority: 1 },
      ready: () => true,
    })
    registerHostPlugin({
      resolveState: resolveHome,
      id: 'home-zzz',
      kind: 'home',
      space: HOST_SPACES.uiHome,
      provides: [HOST_SPACES.uiHome],
      requires: [],
      layer: 'L0',
      titleKey: 'b',
      summaryKey: 'b',
      catalog: { groupId: 'ui', exclusivePriority: 10 },
      ready: () => true,
    })
    const desired = computeDesiredHostPlugins(input())
    assert.equal(desired.has('home-zzz'), true)
    assert.equal(desired.has('home-aaa'), false)
  })

  it('applies plugins in waves when inject requirements are ordered', () => {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'provider-a',
      kind: 'capability',
      space: 'svc.a',
      provides: ['svc.a'],
      requires: [],
      layer: 'L0',
      titleKey: 'a',
      summaryKey: 'a',
      apply: (ctx) => {
        ctx.provide('svc.a', { ok: true })
      },
    })
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'consumer-b',
      kind: 'capability',
      space: 'svc.b',
      provides: ['svc.b'],
      requires: ['svc.a'],
      layer: 'L0',
      titleKey: 'b',
      summaryKey: 'b',
      inject: { required: ['svc.a'] },
      apply: (ctx) => {
        ctx.provide('svc.b', { ok: true })
      },
    })
    applyHostPlugin('provider-a')
    const desired = computeDesiredHostPlugins(input())
    assert.equal(desired.has('provider-a'), true)
    assert.equal(desired.has('consumer-b'), true)
  })
})
