import { installChannelSlot } from './query.ts'
import { resolveFiber, resolveWebSearch } from './hostPluginState.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import {
  injectHostSpace,
  isHostPluginApplied,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
} from './context.ts'
import { mergedShellTabs } from './contributions.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import {
  isHostPluginUserEnabled,
  resetHostPluginPrefsForTests,
  setHostPluginUserEnabled,
} from './hostPluginPrefs.ts'
import { reconcileHostPlugins, refreshAppliedHostPlugin } from './reconcile.ts'
import type { HostRuntimeInput } from './context.ts'
import {
  registerSlotBackend,
  resetSlotBackendsForTests,
  HOST_SLOTS,
} from './slots.ts'
import {
  invokeHostSlot,
  resolveWiredLlmBackendId,
  resolveWiredSpeechAsrBackendId,
  resolveWiredSpeechTtsBackendId,
} from './slotRouter.ts'
import { readFacadeLog, resetFacadeLogForTests } from './facadeLog.ts'
import {
  registerOfficialHostPlugins,
  resetOfficialHostPluginFlagForTests,
} from './plugins/registerOfficial.ts'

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
  resetFacadeLogForTests()
  installChannelSlot(null)
  delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
})

describe('host service refresh', () => {
  it('applies llm-online when account.session becomes satisfied', () => {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'account',
      kind: 'capability',
      space: HOST_SPACES.accountSession,
      provides: [],
      requires: [],
      layer: 'L2',
      titleKey: 'a',
      summaryKey: 'a',
      ready: () => true,
      apply: (ctx) => ctx.provide(HOST_SPACES.accountSession, { getToken: () => 't' }),
    })
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'llm-online',
      kind: 'llm-provider',
      space: HOST_SPACES.llmOnline,
      provides: [HOST_SPACES.llmOnline],
      requires: [],
      inject: { required: [HOST_SPACES.accountSession] },
      layer: 'L2',
      titleKey: 'o',
      summaryKey: 'o',
      ready: (i) => i.hasCloudSession,
      apply: (ctx) => ctx.provide(HOST_SPACES.llmOnline, { id: 'llm-online' }),
    })

    reconcileHostPlugins(input({ hasCloudSession: false }))
    assert.equal(injectHostSpace(HOST_SPACES.llmOnline), undefined)

    reconcileHostPlugins(input({ hasCloudSession: true }))
    assert.deepEqual(injectHostSpace<{ id: string }>(HOST_SPACES.llmOnline), {
      id: 'llm-online',
    })
  })

  it('refreshes account plugin spaces on session flip', () => {
    let session = false
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'account',
      kind: 'capability',
      space: HOST_SPACES.accountSession,
      provides: [],
      requires: [],
      layer: 'L2',
      titleKey: 'a',
      summaryKey: 'a',
      ready: () => true,
      apply: (ctx) => {
        if (session) {
          ctx.provide(HOST_SPACES.accountSession, { getToken: () => 't' })
        } else {
          ctx.provide(HOST_SPACES.uiAccountGate, { kind: 'invite' })
        }
      },
    })
    reconcileHostPlugins(input({ hasCloudSession: false }))
    assert.ok(injectHostSpace(HOST_SPACES.uiAccountGate))
    assert.equal(injectHostSpace(HOST_SPACES.accountSession), undefined)

    session = true
    refreshAppliedHostPlugin('account')
    assert.ok(injectHostSpace(HOST_SPACES.accountSession))
    assert.equal(injectHostSpace(HOST_SPACES.uiAccountGate), undefined)
  })

  it('disposes session-dependent plugins when session clears', () => {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'account',
      kind: 'capability',
      space: HOST_SPACES.accountSession,
      provides: [],
      requires: [],
      layer: 'L2',
      titleKey: 'a',
      summaryKey: 'a',
      ready: () => true,
      apply: (ctx) => ctx.provide(HOST_SPACES.accountSession, { getToken: () => 't' }),
    })
    registerHostPlugin({
      resolveState: resolveWebSearch,
      id: 'web-search',
      kind: 'web-search',
      space: HOST_SPACES.webSearch,
      provides: [HOST_SPACES.webSearch],
      requires: [],
      inject: { required: [HOST_SPACES.accountSession] },
      layer: 'L2',
      titleKey: 'w',
      summaryKey: 'w',
      ready: (i) => i.hasCloudSession && i.cloudEnabled,
      apply: (ctx) => ctx.provide(HOST_SPACES.webSearch, { id: 'web-search' }),
    })

    reconcileHostPlugins(input({ hasCloudSession: true, cloudEnabled: true }))
    assert.ok(injectHostSpace(HOST_SPACES.webSearch))

    reconcileHostPlugins(input({ hasCloudSession: false, cloudEnabled: true }))
    assert.equal(injectHostSpace(HOST_SPACES.webSearch), undefined)
  })
})

describe('shell tab contributions', () => {
  it('omits workbench tab when user toggle is off', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const tabs = mergedShellTabs(input())
    assert.ok(!tabs.some((t) => t.type === 'app' && t.appId === 'today-workbench'))
  })

  it('includes workbench tab when user enables the plugin', () => {
    registerOfficialHostPlugins()
    setHostPluginUserEnabled('tab-app-workbench', true)
    reconcileHostPlugins(input())
    const tabs = mergedShellTabs(input())
    assert.ok(tabs.some((t) => t.type === 'app' && t.appId === 'today-workbench'))
  })

  it('exposes ui.shell.tabs after reconcile', () => {
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const nav = injectHostSpace<{ tabs: unknown[] }>(HOST_SPACES.uiShellTabs)
    assert.ok(nav?.tabs?.length)
  })
})

describe('slot router', () => {
  it('routes wired llm backend by aiTransport', () => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
    assert.equal(resolveWiredLlmBackendId({ aiTransport: 'byok' } as never), 'llm-local')
    assert.equal(
      resolveWiredLlmBackendId({ aiTransport: 'pocket_proxy' } as never, true),
      'llm-online',
    )
    assert.equal(
      resolveWiredLlmBackendId({ aiTransport: 'pocket_proxy' } as never, false),
      'llm-ondevice-llamacpp',
    )
    assert.equal(
      resolveWiredLlmBackendId({ aiTransport: 'ondevice' } as never),
      'llm-ondevice-llamacpp',
    )
    assert.equal(resolveWiredLlmBackendId({ aiTransport: 'off' } as never), '')
    installChannelSlot(null)
    assert.equal(
      resolveWiredLlmBackendId({ aiTransport: 'byok' } as never),
      'llm-ondevice-llamacpp',
    )
  })

  it('does not route pocket_proxy to the official backend without the compile flag', () => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
    assert.equal(
      resolveWiredLlmBackendId({ aiTransport: 'pocket_proxy' } as never, true),
      'llm-local',
    )
  })

  it('routes wired speech backends from on-device prefs', () => {
    assert.equal(resolveWiredSpeechAsrBackendId(), 'speech-asr')
    assert.equal(resolveWiredSpeechTtsBackendId(), 'speech-tts')
  })

  it('invokes the wired speech ASR backend', async () => {
    registerSlotBackend({
      pluginId: 'speech-asr',
      slotId: HOST_SLOTS.speechAsr,
      invoke: async (_method, params) => ({
        text: 'ok',
        params,
      }),
    })
    const out = await invokeHostSlot<{ text: string }>(
      HOST_SLOTS.speechAsr,
      'recognize',
      { audioBase64: 'QQ==' },
    )
    assert.equal(out.text, 'ok')
  })

  it('invokes the sole ready backend', async () => {
    registerSlotBackend({
      pluginId: 'llm-local',
      slotId: HOST_SLOTS.llmChat,
      invoke: async (_method, params) => ({ ok: true, params }),
    })
    const out = await invokeHostSlot<{ ok: boolean }>(
      HOST_SLOTS.llmChat,
      'chatCompletions',
      { n: 1 },
      { preferredProviderId: 'llm-local' },
    )
    assert.equal(out.ok, true)
  })

  it('throws when wired backend is missing', async () => {
    registerSlotBackend({
      pluginId: 'llm-local',
      slotId: HOST_SLOTS.llmChat,
      invoke: async () => ({ ok: true }),
    })
    await assert.rejects(
      () =>
        invokeHostSlot(HOST_SLOTS.llmChat, 'chatCompletions', {}, {
          preferredProviderId: 'llm-online',
        }),
      /wired provider "llm-online" is not ready/,
    )
  })

  it('throws when no backend is ready', async () => {
    await assert.rejects(
      () => invokeHostSlot(HOST_SLOTS.llmChat, 'chatCompletions', {}),
      /host slot unavailable/,
    )
  })

  it('logs routing failures into the facade log', async () => {
    await assert.rejects(
      () => invokeHostSlot(HOST_SLOTS.llmChat, 'chatCompletions', {}),
      /host slot unavailable/,
    )
    const rows = readFacadeLog().filter(
      (r) => r.slotId === HOST_SLOTS.llmChat && r.scope === 'routing',
    )
    assert.ok(rows.length >= 1)
    assert.match(rows[0]!.message, /chatCompletions host slot unavailable/)
  })

  it('auto-starts: reconciles on demand when a wired backend is not applied yet', async () => {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'llm-local',
      kind: 'llm-provider',
      space: HOST_SPACES.llmLocal,
      provides: [HOST_SPACES.llmLocal],
      requires: [],
      layer: 'L1',
      titleKey: 'l',
      summaryKey: 'l',
      slot: { id: HOST_SLOTS.llmChat, policy: 'facade', role: 'backend' },
      ready: () => true,
      apply: (ctx) => {
        ctx.provide(HOST_SPACES.llmLocal, { id: 'llm-local' })
        registerSlotBackend({
          pluginId: 'llm-local',
          slotId: HOST_SLOTS.llmChat,
          ready: () => true,
          invoke: async () => ({ ok: true }),
        })
      },
    })
    // No reconcile yet: the backend is neither applied nor registered, so the
    // first invoke must reconcile on demand instead of failing.
    const out = await invokeHostSlot<{ ok: boolean }>(
      HOST_SLOTS.llmChat,
      'chatCompletions',
      {},
      { preferredProviderId: 'llm-local' },
    )
    assert.equal(out.ok, true)
    assert.ok(
      readFacadeLog().some((r) => r.scope === 'autostart' && r.message.includes('reconcile + retry')),
    )
  })

  it('invokes the sole ready backend via auto-start when wired id is empty', async () => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'llm-local',
      kind: 'llm-provider',
      space: HOST_SPACES.llmLocal,
      provides: [HOST_SPACES.llmLocal],
      requires: [],
      layer: 'L1',
      titleKey: 'l',
      summaryKey: 'l',
      slot: { id: HOST_SLOTS.llmChat, policy: 'facade', role: 'backend' },
      ready: () => true,
      apply: (ctx) => {
        ctx.provide(HOST_SPACES.llmLocal, { id: 'llm-local' })
        registerSlotBackend({
          pluginId: 'llm-local',
          slotId: HOST_SLOTS.llmChat,
          ready: () => true,
          invoke: async () => ({ ok: true }),
        })
      },
    })
    const out = await invokeHostSlot<{ ok: boolean }>(
      HOST_SLOTS.llmChat,
      'chatCompletions',
      {},
    )
    assert.equal(out.ok, true)
  })
})

describe('harness service plugin', () => {
  it('registers harness.rules without polluting agent prefix', async () => {
    const { AGENT_SYSTEM_PROMPT } = await import('../systemPrompt.ts')
    const before = AGENT_SYSTEM_PROMPT
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const harness = injectHostSpace<{ injectForAiChat: (m: unknown[], b: string) => unknown[] }>(
      HOST_SPACES.harnessRules,
    )
    assert.ok(harness?.injectForAiChat)
    const { AGENT_SYSTEM_PROMPT: after } = await import('../systemPrompt.ts')
    assert.equal(before, after)
    const out = harness!.injectForAiChat(
      [{ role: 'user', content: 'hi' }],
      'rules block',
    )
    assert.equal(out.length, 2)
    assert.equal((out[0] as { role: string }).role, 'system')
  })
})

describe('llm chat facade routing', () => {
  it('calls invokeHostSlot statically so Vite does not deadlock the dynamic chunk', () => {
    const src = readFileSync(
      new URL('../../../plugins/ai-access-byok/web/registerLlmChatFacade.ts', import.meta.url),
      'utf8',
    )
    const llmBlock = src.slice(src.indexOf("id: 'llm-chat-facade'"))
    const slm = readFileSync(
      new URL('../../../plugins/slm-reply/web/registerSlmChatFacade.ts', import.meta.url),
      'utf8',
    )
    assert.match(src, /invokeHostSlot,\s*[\n\r]+  resolveWiredLlmBackendId/)
    assert.doesNotMatch(llmBlock, /await import\(/)
    assert.doesNotMatch(slm, /await import\(/)
    assert.match(llmBlock, /return invokeHostSlot</)
    assert.match(slm, /return invokeHostSlot</)
    assert.match(src, /function byokChatBody\(/)
    assert.match(src, /const prepared = byokChatBody\(body, settings\)/)
    assert.match(src, /body: prepared/)
    assert.doesNotMatch(src, /JSON\.stringify\(body\)/)
    assert.doesNotMatch(src, /body:\s*body\b/)
  })
})

describe('studio harness facade routing', () => {
  it('calls invokeHostSlot statically so Vite does not deadlock the dynamic chunk', () => {
    const src = readFileSync(
      new URL('../../../plugins/studio-harness/web/studioHarnessImpl.ts', import.meta.url),
      'utf8',
    )
    assert.match(
      src,
      /import \{ invokeHostSlot \} from '\.\.\/\.\.\/\.\.\/src\/lib\/capability\/slotRouter\.ts'/,
    )
    assert.doesNotMatch(src, /await import\('\.\.\/slotRouter\.ts'\)/)
    assert.match(src, /return invokeHostSlot\(/)
  })
})

describe('host plugin user toggles', () => {
  it('respects defaultEnabled false until user enables', () => {
    registerOfficialHostPlugins()
    assert.equal(isHostPluginUserEnabled('tab-app-workbench'), false)
    reconcileHostPlugins(input())
    assert.equal(isHostPluginApplied('tab-app-workbench'), false)
  })
})
