import { readStudioAgentRunSource, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../capability/context.ts'
import {
  agentCompanionApi,
  companionPageApi,
} from './agentCompanion.ts'
import { registerAgentCompanionPlugins } from '../../../plugins/agent-companion/web/registerAgentCompanion.ts'
import { resetAgentCompanionStateForTests } from '../../../plugins/agent-companion/web/state.ts'
import { clearAttachmentStack } from '../agent/attachmentStack.ts'
import type { ChatMessage, PocketApp } from '../../types'
import {
  bindCreateSessionRuntime,
  getCreateSessionRuntime,
  type CreateSessionRuntime,
} from './createSessionRuntime.ts'
import {
  bindForegroundSessionHost,
  clearForegroundSessionHost,
  getCreateFloors,
  publishCreateFloors,
  releaseCreateFloors,
  resetCreateFloorsForTests,
  resolveStudioSessionHost,
  subscribeCreateFloors,
  type CreateFloorsSnapshot,
} from './createSurfaceBridge.tsx'
import {
  bindSessionActions,
  requireSessionActions,
} from './sessionActions.ts'
import {
  previewStageIds,
  registerPreviewStage,
  releaseStudioSlots,
  resetStudioSlotsForTests,
} from './studioSlots.tsx'
import {
  activateStudioPlugins,
  deactivateStudioPlugins,
  resetStudioPluginsForTests,
  type StudioPluginHost,
} from './studioPluginHost.ts'
import {
  activateLightApp,
  attachLightApp,
  deactivateLightApp,
  resetLightAppCompanionForTests,
} from '../../light-app/activate.tsx'
import { confirmCreatePlan } from '../../light-app/createSession.ts'

const IDEA = '记账本\n记下每天的花销'

function pluginHost(app: PocketApp): StudioPluginHost {
  return {
    getApp: () => app,
    subscribe: () => () => {},
    appendTranscript: () => {},
    runAgent: async () => ({ ok: true }),
    persist: async (next) => next,
    send: async () => {},
    openRun: () => {},
    setBusy: () => {},
    canRun: () => false,
    getSettings: () => ({
      providers: [],
      effortBindings: {
        turbo: { providerId: 'byok', modelId: 'm' },
        standard: { providerId: 'byok', modelId: 'm' },
        siege: { providerId: 'byok', modelId: 'm' },
        uncapped: { providerId: 'byok', modelId: 'm' },
      },
      baseUrl: '',
      apiKey: '',
      model: '',
    }),
  }
}

function appNamed(id: string, name: string): PocketApp {
  return {
    id,
    name,
    messages: [
      {
        id: `${id}-idea`,
        role: 'assistant',
        kind: 'idea',
        content: IDEA,
        createdAt: 1,
      } as ChatMessage,
    ],
    files: {},
  } as PocketApp
}

function emptyApp(id: string, name: string): PocketApp {
  return { id, name, messages: [], files: {} } as PocketApp
}

function runtimeFor(
  app: PocketApp,
  onAppChange: (next: PocketApp) => void,
): CreateSessionRuntime {
  const appRef = { current: app }
  return {
    hostRef: {
      current: {
        app,
        appRef,
        tr: (key: string) => key,
        persist: async (next) => next,
        persistChain: { current: Promise.resolve() },
        onAppChange: (next) => {
          appRef.current = next
          onAppChange(next)
        },
        appendTranscript: async () => {},
        replaceTranscript: async () => {},
        setComposerError: () => {},
        draft: '',
        allowHeavyProjects: false,
      },
    },
    ideaAbortRef: { current: null },
    ideaBusyRef: { current: false },
    setIdeaBusy: () => {},
    persist: async (next) => next,
    liveAskRef: { current: null },
    setAwaitingUser: () => {},
    setLiveAsk: () => {},
    busyRef: { current: false },
    awaitingUserRef: { current: false },
    writeFirstAwaitingRevisionRef: { current: null },
    makeFollowUpSentRevisionRef: { current: null },
    pendingContinueMakingRef: { current: null },
    pendingCreatePlanSubmitRef: { current: null },
    lastBriefRecapRef: { current: '' },
    lockMakeFollowUp: () => {},
    markWriteFirstAwaiting: () => {},
    send: async () => {},
  }
}

function floors(
  page: CreateFloorsSnapshot['requestedPage'],
  onDismissPage: () => void = () => {},
): CreateFloorsSnapshot {
  return {
    idea: null,
    plan: null,
    preview: null,
    history: null,
    previewReady: false,
    foot: null,
    requestedPage: page,
    onDismissPage,
    onRequestPage: () => {},
  }
}

function bootCompanion(): void {
  resetHostPluginRuntimeForTests()
  resetAgentCompanionStateForTests()
  clearAttachmentStack()
  resetCreateFloorsForTests()
  resetStudioSlotsForTests()
  resetLightAppCompanionForTests()
  resetStudioPluginsForTests()
  registerAgentCompanionPlugins()
  applyHostPlugin('companion-page')
  applyHostPlugin('quick-commands')
  applyHostPlugin('agent-companion')
}

describe('studio plugin state is per session', () => {
  beforeEach(() => {
    bootCompanion()
  })

  afterEach(() => {
    deactivateLightApp()
    deactivateStudioPlugins()
    resetStudioPluginsForTests()
    resetLightAppCompanionForTests()
    resetCreateFloorsForTests()
    resetStudioSlotsForTests()
    resetAgentCompanionStateForTests()
    resetHostPluginRuntimeForTests()
    clearAttachmentStack()
  })

  it('rebinding one session does not retarget another session confirm', () => {
    const appA = appNamed('a', '甲')
    const appB = appNamed('b', '乙')
    const hostA = pluginHost(appA)
    const hostB = pluginHost(appB)
    const seen: string[] = []
    const rtA = runtimeFor(appA, (next) => seen.push(next.id))
    const rtB = runtimeFor(appB, (next) => seen.push(next.id))
    bindCreateSessionRuntime(hostA, rtA)
    bindCreateSessionRuntime(hostB, rtB)
    bindCreateSessionRuntime(hostA, rtA)
    bindSessionActions(hostB, {
      startIdea: () => {},
      abortIdea: () => {},
      confirmPlan: (opts) =>
        confirmCreatePlan(getCreateSessionRuntime(hostB), opts),
      confirmHostMake: () => false,
    })
    const ok = requireSessionActions(hostB).confirmPlan({
      adoptIdea: true,
      ideaContent: IDEA,
      resume: false,
    })
    assert.equal(ok, true)
    assert.deepEqual(seen, ['b'])
    assert.equal(appA.createPlan, undefined)
    assert.equal(appA.name, '甲')
  })

  it('confirms a parked session without a foreground activation', () => {
    const appA = appNamed('a', '甲')
    const hostA = pluginHost(appA)
    const seen: string[] = []
    bindCreateSessionRuntime(hostA, runtimeFor(appA, (next) => seen.push(next.id)))
    const detach = attachLightApp(hostA)
    try {
      assert.equal(companionPageApi.getOpen(), null)
      const ok = requireSessionActions(hostA).confirmPlan({
        adoptIdea: true,
        ideaContent: IDEA,
        resume: false,
      })
      assert.equal(ok, true)
      assert.deepEqual(seen, ['a'])
      assert.throws(
        () => requireSessionActions(pluginHost(emptyApp('c', '丙'))),
        /创作会话动作还没挂上/,
      )
    } finally {
      detach()
    }
  })

  it('keeps floors and the open page on the session that owns them', () => {
    const hostA = pluginHost(emptyApp('a', '甲'))
    const hostB = pluginHost(emptyApp('b', '乙'))
    publishCreateFloors(hostB, floors('idea'))
    activateLightApp(hostB, '乙')
    assert.equal(companionPageApi.getOpen(), null)
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-idea')
    let notified = 0
    const unsub = subscribeCreateFloors(hostB, () => {
      notified += 1
    })
    publishCreateFloors(hostA, floors('process'))
    assert.equal(notified, 0)
    assert.equal(getCreateFloors(hostB).requestedPage, 'idea')
    assert.equal(getCreateFloors(hostA).requestedPage, 'process')
    assert.equal(companionPageApi.getOpen(), null)
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-idea')
    unsub()
  })

  it('keeps a preview stage on its session after the foreground leaves', () => {
    const hostA = pluginHost(emptyApp('a', '甲'))
    const hostB = pluginHost(emptyApp('b', '乙'))
    const detachB = attachLightApp(hostB)
    const detachA = attachLightApp(hostA)
    const unreg = registerPreviewStage(hostB, {
      id: 'voxel-preview',
      order: 0,
      render: () => null,
    })
    try {
      assert.deepEqual(previewStageIds(hostA), [])
      assert.deepEqual(previewStageIds(hostB), ['voxel-preview'])
      activateStudioPlugins(hostB)
      deactivateStudioPlugins()
      assert.deepEqual(previewStageIds(hostA), [])
      assert.deepEqual(previewStageIds(hostB), ['voxel-preview'])
    } finally {
      unreg()
      detachA()
      detachB()
    }
  })

  it('does not carry a dismissed idea into the next session', () => {
    const hostA = pluginHost(emptyApp('a', '甲'))
    let dismissedA = 0
    let dismissedB = 0
    publishCreateFloors(hostA, floors('idea', () => { dismissedA += 1 }))
    activateLightApp(hostA, '甲')
    assert.equal(companionPageApi.getOpen(), null)
    agentCompanionApi.leave()
    // Leaving the idea face sends session A back to its chat face.
    assert.equal(dismissedA, 1)
    deactivateLightApp()
    const hostB = pluginHost(emptyApp('b', '乙'))
    publishCreateFloors(hostB, floors('idea', () => { dismissedB += 1 }))
    activateLightApp(hostB, '乙')
    assert.equal(companionPageApi.getOpen(), null)
    // Session B shows the face it asked for; A's dismissal does not bounce it.
    assert.equal(dismissedB, 0)
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-idea')
  })

  it('drops floors and preview when the session is released', () => {
    const host = pluginHost(emptyApp('a', '甲'))
    publishCreateFloors(host, floors('idea'))
    registerPreviewStage(host, {
      id: 'voxel-preview',
      order: 0,
      render: () => null,
    })
    assert.equal(getCreateFloors(host).requestedPage, 'idea')
    assert.deepEqual(previewStageIds(host), ['voxel-preview'])
    releaseCreateFloors(host)
    releaseStudioSlots(host)
    assert.equal(getCreateFloors(host).requestedPage, 'process')
    assert.equal(getCreateFloors(host).idea, null)
    assert.deepEqual(previewStageIds(host), [])
  })

  it('uses the foreground host when a page renders outside the session', () => {
    const hostA = pluginHost(emptyApp('a', '甲'))
    const hostB = pluginHost(emptyApp('b', '乙'))
    assert.throws(() => resolveStudioSessionHost(null), /创作会话尚未就绪/)
    bindForegroundSessionHost(hostA)
    assert.equal(resolveStudioSessionHost(null), hostA)
    assert.equal(resolveStudioSessionHost(hostB), hostB)
    clearForegroundSessionHost(hostB)
    assert.equal(resolveStudioSessionHost(null), hostA)
    clearForegroundSessionHost(hostA)
    assert.throws(() => resolveStudioSessionHost(null), /创作会话尚未就绪/)
  })

  it('does not read session actions or the runtime from a global', () => {
    const view = readStudioViewSource()
    const hook = readStudioAgentRunSource()
    assert.doesNotMatch(view, /getSessionActions\(\)\?/)
    assert.doesNotMatch(hook, /getSessionActions\(\)\?/)
    assert.doesNotMatch(hook, /bindCreateSessionRuntime\(/)
    assert.match(view, /bindCreateSessionRuntime\(pluginHost/)
    assert.match(view, /attachStudioPlugins\(pluginHost\)/)
    assert.match(view, /releaseCreateFloors\(pluginHost\)/)
    assert.match(view, /releaseStudioSlots\(pluginHost\)/)
    assert.match(
      view,
      /bindForegroundSessionHost\(pluginHost\)\s*activateStudioPlugins\(pluginHost\)/,
    )
    assert.match(
      view,
      /clearForegroundSessionHost\(pluginHost\)\s*deactivateStudioPlugins\(\)/,
    )
  })
})
