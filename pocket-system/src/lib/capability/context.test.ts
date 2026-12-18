import { resolveActive, resolveFiber, resolveHome, resolveStudioChrome } from './hostPluginState.ts'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  disposeHostPlugin,
  injectHostSpace,
  isHostPluginApplied,
  isHostSpaceActive,
  listAppliedHostPluginIds,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
} from './context.ts'
import { type HostRuntimeInput } from './context.ts'
import { reconcileHostPlugins } from './reconcile.ts'
import { HOST_SPACES } from './hostPlugins.ts'

function input(partial: Partial<HostRuntimeInput> = {}): HostRuntimeInput {
  return {
    fiberState: () => undefined,
    aiTransport: 'byok',
    hasLocalLlmKey: false,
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
})

describe('host plugin context', () => {
  it('applies, provides a space, and disposes effects in reverse', () => {
    const log: string[] = []
    registerHostPlugin({
      resolveState: resolveActive,
      id: 'alpha',
      kind: 'device-io',
      space: 'test.a',
      provides: ['test.a'],
      requires: [],
      layer: 'L0',
      titleKey: 'a',
      summaryKey: 'a',
      apply: (ctx) => {
        ctx.provide('test.a', { n: 1 })
        ctx.effect(() => {
          log.push('setup-1')
          return () => log.push('teardown-1')
        })
        ctx.effect(() => {
          log.push('setup-2')
          return () => log.push('teardown-2')
        })
      },
    })
    applyHostPlugin('alpha')
    assert.equal(isHostPluginApplied('alpha'), true)
    assert.equal(isHostSpaceActive('test.a'), true)
    assert.deepEqual(injectHostSpace<{ n: number }>('test.a'), { n: 1 })
    assert.deepEqual(log, ['setup-1', 'setup-2'])
    disposeHostPlugin('alpha')
    assert.deepEqual(log, ['setup-1', 'setup-2', 'teardown-2', 'teardown-1'])
    assert.equal(isHostSpaceActive('test.a'), false)
  })

  it('blocks apply until required space has a desired provider', () => {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'mic',
      kind: 'speech-io',
      space: HOST_SPACES.speechMic,
      provides: [HOST_SPACES.speechMic],
      requires: [],
      layer: 'L0',
      titleKey: 'm',
      summaryKey: 'm',
      ready: () => true,
    })
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'asr',
      kind: 'speech-io',
      space: HOST_SPACES.speechAsr,
      provides: [HOST_SPACES.speechAsr],
      requires: [HOST_SPACES.speechMic],
      layer: 'L2',
      titleKey: 's',
      summaryKey: 's',
      ready: (i) => i.cloudEnabled,
    })
    reconcileHostPlugins(input({ cloudEnabled: true }))
    assert.deepEqual(listAppliedHostPluginIds().sort(), ['asr', 'mic'])
    reconcileHostPlugins(input({ cloudEnabled: false }))
    assert.deepEqual(listAppliedHostPluginIds(), ['mic'])
  })

  it('swaps exclusive space providers', () => {
    registerHostPlugin({
      resolveState: resolveHome,
      id: 'home-a',
      kind: 'home',
      space: HOST_SPACES.uiHome,
      provides: [HOST_SPACES.uiHome],
      requires: [],
      layer: 'L0',
      titleKey: 'h',
      summaryKey: 'h',
      ready: (i) => i.activeHomePluginId === 'home-a',
      apply: (ctx) => ctx.provide(HOST_SPACES.uiHome, { id: 'a' }),
    })
    registerHostPlugin({
      resolveState: resolveHome,
      id: 'home-b',
      kind: 'home',
      space: HOST_SPACES.uiHome,
      provides: [HOST_SPACES.uiHome],
      requires: [],
      layer: 'L0',
      titleKey: 'h',
      summaryKey: 'h',
      ready: (i) => i.activeHomePluginId === 'home-b',
      apply: (ctx) => ctx.provide(HOST_SPACES.uiHome, { id: 'b' }),
    })
    reconcileHostPlugins(input({ activeHomePluginId: 'home-a' }))
    assert.deepEqual(injectHostSpace<{ id: string }>(HOST_SPACES.uiHome), {
      id: 'a',
    })
    reconcileHostPlugins(input({ activeHomePluginId: 'home-b' }))
    assert.equal(isHostPluginApplied('home-a'), false)
    assert.deepEqual(injectHostSpace<{ id: string }>(HOST_SPACES.uiHome), {
      id: 'b',
    })
  })

  it('swaps exclusive studio chrome providers', () => {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'studio-official',
      kind: 'capability',
      space: HOST_SPACES.studioSurface,
      provides: [HOST_SPACES.studioSurface],
      requires: [],
      layer: 'L0',
      titleKey: 's',
      summaryKey: 's',
      ready: () => true,
      apply: (ctx) => ctx.provide(HOST_SPACES.studioSurface, { id: 'studio-official' }),
    })
    registerHostPlugin({
      resolveState: resolveStudioChrome,
      id: 'studio-chrome-rail',
      kind: 'studio-chrome',
      space: HOST_SPACES.uiStudioChrome,
      provides: [HOST_SPACES.uiStudioChrome],
      requires: [HOST_SPACES.studioSurface],
      inject: { required: [HOST_SPACES.studioSurface] },
      layer: 'L0',
      titleKey: 'r',
      summaryKey: 'r',
      ready: (i) => i.activeStudioChromeId === 'studio-chrome-rail',
      apply: (ctx) => ctx.provide(HOST_SPACES.uiStudioChrome, { id: 'studio-chrome-rail' }),
    })
    registerHostPlugin({
      resolveState: resolveStudioChrome,
      id: 'studio-chrome-mascot',
      kind: 'studio-chrome',
      space: HOST_SPACES.uiStudioChrome,
      provides: [HOST_SPACES.uiStudioChrome],
      requires: [HOST_SPACES.studioSurface],
      inject: { required: [HOST_SPACES.studioSurface] },
      layer: 'L0',
      titleKey: 'm',
      summaryKey: 'm',
      ready: (i) => i.activeStudioChromeId === 'studio-chrome-mascot',
      apply: (ctx) =>
        ctx.provide(HOST_SPACES.uiStudioChrome, { id: 'studio-chrome-mascot' }),
    })
    reconcileHostPlugins(input({ activeStudioChromeId: 'studio-chrome-mascot' }))
    assert.deepEqual(injectHostSpace<{ id: string }>(HOST_SPACES.uiStudioChrome), {
      id: 'studio-chrome-mascot',
    })
    reconcileHostPlugins(input({ activeStudioChromeId: 'studio-chrome-rail' }))
    assert.equal(isHostPluginApplied('studio-chrome-mascot'), false)
    assert.deepEqual(injectHostSpace<{ id: string }>(HOST_SPACES.uiStudioChrome), {
      id: 'studio-chrome-rail',
    })
  })
})
