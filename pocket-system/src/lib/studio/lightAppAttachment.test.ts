import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  disposeHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../capability/context.ts'
import {
  agentCompanionApi,
  companionPageApi,
  quickCommandsApi,
} from './agentCompanion.ts'
import { registerAgentCompanionPlugins } from '../../../plugins/agent-companion/web/registerAgentCompanion.ts'
import { resetAgentCompanionStateForTests } from '../../../plugins/agent-companion/web/state.ts'
import { clearAttachmentStack, hasAttachment } from '../agent/attachmentStack.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import type { PocketApp } from '../../types'
import {
  publishCreateFloors,
  resetCreateFloorsForTests,
} from './createSurfaceBridge.tsx'
import {
  activateLightApp,
  deactivateLightApp,
  resetLightAppCompanionForTests,
} from '../../light-app/activate.tsx'
import { LIGHT_APP_ATTACHMENT_ID } from './lightAppAttachment.ts'
import { getCommandChrome } from './commandChrome.tsx'
import type { StudioPluginHost } from './studioPluginHost.ts'

function hostFor(app: PocketApp): {
  host: StudioPluginHost
  notify: () => void
} {
  let notify = () => {}
  const host = {
    getApp: () => app,
    subscribe: (fn: () => void) => {
      notify = fn
      return () => {}
    },
    appendTranscript: () => {},
    runAgent: async () => ({ ok: true }),
    persist: async (next: PocketApp) => next,
    send: async () => {},
    openRun: () => {},
    setBusy: () => {},
    canRun: () => false,
    getSettings: () => ({}) as ReturnType<StudioPluginHost['getSettings']>,
  } satisfies StudioPluginHost
  return { host, notify: () => notify() }
}

function publishRequested(
  host: StudioPluginHost,
  page: 'process' | 'idea' | 'plan' | 'preview' | 'history',
  onDismissPage: () => void,
): void {
  publishCreateFloors(host, {
    idea: null,
    plan: null,
    preview: null,
    history: null,
    previewReady: false,
    foot: null,
    requestedPage: page,
    onDismissPage,
    onRequestPage: () => {},
  })
}

function appNamed(name: string, progress: boolean): PocketApp {
  return {
    id: 'app-light',
    name,
    messages: progress
      ? [{ id: 'm1', role: 'user', kind: 'chat', content: '做个记账' }]
      : [],
  } as PocketApp
}

describe('light-app package registers the three seats', () => {
  beforeEach(() => {
    resetHostPluginRuntimeForTests()
    resetAgentCompanionStateForTests()
    clearAttachmentStack()
    resetCreateFloorsForTests()
    resetLightAppCompanionForTests()
    registerAgentCompanionPlugins()
    applyHostPlugin('companion-page')
    applyHostPlugin('quick-commands')
    applyHostPlugin('agent-companion')
  })

  afterEach(() => {
    deactivateLightApp()
    resetHostPluginRuntimeForTests()
    resetAgentCompanionStateForTests()
    clearAttachmentStack()
    resetCreateFloorsForTests()
    setLocaleForTests('zh-CN')
  })

  it('contributes two tabs on the chat face without replacing other owners', () => {
    quickCommandsApi.register({ id: 'other-cmd', label: '别的', prompt: 'x' })
    quickCommandsApi.contribute('other', ['other-cmd'])
    const { host } = hostFor(appNamed('测应用', true))
    activateLightApp(host, '测应用')
    assert.equal(hasAttachment(LIGHT_APP_ATTACHMENT_ID), true)
    assert.equal(companionPageApi.getOpen(), null)
    assert.deepEqual(
      quickCommandsApi.listVisible().map((c) => c.testId),
      [undefined, 'create-open-chat', 'create-open-make'],
    )
    companionPageApi.open('light-app-idea')
    assert.equal(companionPageApi.getOpen()?.presentation, 'modal')
    deactivateLightApp()
    assert.deepEqual(
      quickCommandsApi.listVisible().map((c) => c.id),
      ['other-cmd'],
    )
  })

  it('reads canRun from the same host object after it changes', () => {
    const { host } = hostFor(appNamed('测应用', true))
    activateLightApp(host, '测应用')
    assert.equal(getCommandChrome('light-app-open-preview')?.enabled?.(), false)
    host.canRun = () => true
    assert.equal(getCommandChrome('light-app-open-preview')?.enabled?.(), true)
    assert.equal(getCommandChrome('light-app-open-run')?.enabled?.(), true)
    const view = readStudioViewSource()
    assert.match(view, /pluginHost\.canRun = \(\) => createModeRunEnabled/)
    assert.equal([...view.matchAll(/pluginHostRef\.current =/g)].length, 1)
  })

  it('fails visibly after disposing agent-companion', () => {
    disposeHostPlugin('agent-companion')
    const { host } = hostFor(appNamed('测应用', false))
    assert.throws(() => activateLightApp(host), /阶段组合/)
    assert.equal(hasAttachment(LIGHT_APP_ATTACHMENT_ID), false)
    companionPageApi.register({ id: 'orphan', title: '页' })
    companionPageApi.open('orphan')
    quickCommandsApi.register({
      id: 'orphan-cmd',
      label: '指令',
      prompt: 'x',
    })
    quickCommandsApi.setVisible(['orphan-cmd'])
    assert.equal(companionPageApi.getOpen()?.id, 'orphan')
    assert.equal(quickCommandsApi.listVisible()[0]?.id, 'orphan-cmd')
  })

  it('chip and page labels follow the UI locale', () => {
    const wired = hostFor(appNamed('测应用', true))
    try {
      setLocaleForTests('en')
      activateLightApp(wired.host)
      assert.deepEqual(
        quickCommandsApi.listVisible().map((c) => c.label),
        ['Chat', 'Make'],
      )
      publishRequested(wired.host, 'plan', () => {})
      wired.notify()
      assert.deepEqual(
        quickCommandsApi.listVisible().map((c) => c.label),
        ['Chat', 'Make', 'Idea', 'Plan', 'Preview', 'History', 'Run'],
      )
      companionPageApi.open('light-app-plan')
      assert.equal(companionPageApi.getOpen()?.title, 'Plan')
      companionPageApi.close()

      setLocaleForTests('zh-CN')
      wired.notify()
      assert.deepEqual(
        quickCommandsApi.listVisible().map((c) => c.label),
        ['对话', '制作', '创意', '计划', '预览', '历史', '运行'],
      )
    } finally {
      setLocaleForTests('zh-CN')
    }
  })

  it('requested plan tracks stage without a companion modal', () => {
    const { host } = hostFor(appNamed('测应用', true))
    publishRequested(host, 'plan', () => {})
    activateLightApp(host, '测应用')
    assert.equal(companionPageApi.getOpen(), null)
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-plan')
    publishRequested(host, 'idea', () => {})
    assert.equal(companionPageApi.getOpen(), null)
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-idea')
  })

  it('leaving the idea stage bounces a host reopen of idea', () => {
    let page: 'process' | 'idea' | 'plan' | 'preview' = 'idea'
    const { host } = hostFor(appNamed('测应用', true))
    publishRequested(host, 'idea', () => {
      page = 'process'
      publishRequested(host, 'process', () => {})
    })
    activateLightApp(host, '测应用')
    assert.equal(companionPageApi.getOpen(), null)
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-idea')
    agentCompanionApi.leave()
    // The sheet falls back to the chat face; no face is left without a stage.
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-chat')
    assert.equal(page, 'process')
    page = 'idea'
    publishRequested(host, 'idea', () => {
      page = 'process'
      publishRequested(host, 'process', () => {})
    })
    assert.equal(companionPageApi.getOpen(), null)
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-chat')
    assert.equal(page, 'process')
  })

  it('steps belong to the make tab and the tabs split the keys by tier', () => {
    const { host } = hostFor(appNamed('测应用', true))
    activateLightApp(host, '测应用')
    const tiers = (ids: readonly string[]) =>
      ids.map((id) => quickCommandsApi.listVisible().find((c) => c.id === id)?.tier)
    assert.deepEqual(
      quickCommandsApi.listVisible().map((c) => [c.id, c.tier ?? 'tab']),
      [
        ['light-app-open-chat', 'tab'],
        ['light-app-open-make', 'tab'],
      ],
    )
    publishRequested(host, 'idea', () => {})
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-idea')
    assert.deepEqual(
      tiers([
        'light-app-open-chat',
        'light-app-open-make',
        'light-app-open-idea',
        'light-app-open-plan',
        'light-app-open-preview',
        'light-app-open-history',
        'light-app-open-run',
      ]),
      // Run is a head action: it sits beside the tabs, never among the steps.
      ['tab', 'tab', 'step', 'step', 'step', 'step', 'head-action'],
    )
    agentCompanionApi.enter('light-app-chat')
    assert.deepEqual(
      quickCommandsApi.listVisible().map((c) => c.id),
      ['light-app-open-chat', 'light-app-open-make'],
    )
  })

  it('history is a place in the make tab, not a step of the work', () => {
    const { host } = hostFor(appNamed('测应用', true))
    activateLightApp(host, '测应用')
    publishRequested(host, 'history', () => {})
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-history')
    assert.equal(getCommandChrome('light-app-open-history')?.pressed?.(), true)
    assert.equal(getCommandChrome('light-app-open-history')?.progress, undefined)
    assert.equal(getCommandChrome('light-app-open-make')?.pressed?.(), true)
    assert.ok(
      quickCommandsApi
        .listVisible()
        .some((c) => c.id === 'light-app-open-history' && c.tier === 'step'),
    )
  })

  it('hides the idea step when making has started and the idea surface is idle', () => {
    let dismissed = false
    const requestedPages: string[] = []
    const { host, notify } = hostFor(appNamed('测应用', true))
    activateLightApp(host, '测应用')
    const blankIdeaFloor = {
      iterateScope: true,
      showIdeaScope: false,
      ideaScopeOpen: false,
      ideaSurfaceActive: false,
      scope: null,
      inspireLabel: '生成创意',
      inspireDisabled: false,
      onOpenInspire: () => {},
      bench: null,
    }
    publishCreateFloors(host, {
      idea: blankIdeaFloor,
      plan: null,
      history: null,
      preview: null,
      previewReady: false,
      foot: null,
      requestedPage: 'plan',
      onDismissPage: () => {
        dismissed = true
      },
      onRequestPage: (p) => {
        requestedPages.push(p)
      },
    })
    notify()
    assert.equal(
      quickCommandsApi.listVisible().some((c) => c.id === 'light-app-open-idea'),
      false,
    )
    assert.ok(
      quickCommandsApi.listVisible().some((c) => c.id === 'light-app-open-plan'),
    )
    // Idea surface open: the step is on the row and nothing is moved.
    publishCreateFloors(host, {
      idea: { ...blankIdeaFloor, ideaScopeOpen: true, ideaSurfaceActive: true },
      plan: null,
      history: null,
      preview: null,
      previewReady: false,
      foot: null,
      requestedPage: 'idea',
      onDismissPage: () => {
        dismissed = true
      },
      onRequestPage: (p) => {
        requestedPages.push(p)
      },
    })
    notify()
    assert.ok(
      quickCommandsApi.listVisible().some((c) => c.id === 'light-app-open-idea'),
    )
    assert.deepEqual(requestedPages, [])
    // Surface closed while still on idea: move to the plan face. Dismissing
    // would collapse the whole create sheet.
    publishCreateFloors(host, {
      idea: blankIdeaFloor,
      plan: null,
      history: null,
      preview: null,
      previewReady: false,
      foot: null,
      requestedPage: 'idea',
      onDismissPage: () => {
        dismissed = true
      },
      onRequestPage: (p) => {
        requestedPages.push(p)
      },
    })
    notify()
    assert.ok(requestedPages.length > 0)
    assert.ok(requestedPages.every((p) => p === 'plan'))
    assert.equal(dismissed, false)
  })

  it('the make tab reopens the face the user left, or the new step when the work moved on', () => {
    let page: 'process' | 'idea' | 'plan' | 'preview' | 'history' = 'process'
    let app = {
      ...appNamed('测应用', true),
      files: { 'index.html': '<html data-pocket-empty-starter="1"><body><main id="app"><h1>t</h1><p>p</p></main></body></html>' },
    } as unknown as PocketApp
    const wired = hostFor(app)
    wired.host.getApp = () => app
    let canRun = false
    wired.host.canRun = () => canRun
    const publish = () =>
      publishCreateFloors(wired.host, {
        idea: null,
        plan: null,
        preview: null,
        history: null,
        previewReady: false,
        foot: null,
        requestedPage: page,
        onDismissPage: () => {},
        onRequestPage: () => {},
      })
    publish()
    activateLightApp(wired.host, '测应用')
    const openMake = () => getCommandChrome('light-app-open-make')?.onActivate?.()
    assert.equal(getCommandChrome('light-app-open-make')?.pressed?.(), false)
    // Nothing visited yet: the make tab opens where the work stands (idea).
    openMake()
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-idea')
    // The user stood on plan, then went back to chat.
    page = 'plan'
    publish()
    assert.equal(getCommandChrome('light-app-open-make')?.pressed?.(), true)
    page = 'process'
    publish()
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-chat')
    openMake()
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-plan')
    // History counts as a face the user can stand on.
    page = 'history'
    publish()
    page = 'process'
    publish()
    openMake()
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-history')
    // The work reached a usable app while the user was in chat.
    page = 'process'
    publish()
    app = {
      ...app,
      files: { 'index.html': '<html><body>x</body></html>' },
    } as unknown as PocketApp
    canRun = true
    wired.notify()
    openMake()
    assert.equal(agentCompanionApi.getActiveStageId(), 'light-app-preview')
  })
})
