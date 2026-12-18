import { readCreateReplaySource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chatCompletions } from '../chatClient.ts'
import {
  applyHostPlugin,
  injectHostSpace,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../capability/context.ts'
import { resolveFiber } from '../capability/hostPluginState.ts'
import { HOST_SPACES } from '../capability/hostSpaces.ts'
import {
  __setProtocolWiresForTests,
  listProtocolWires,
  type ProtocolWire,
} from '../llm/protocolWireRegistry.ts'
import type { ApiSettings } from '../../types.ts'
import {
  CREATE_SESSION_ONESHOT_SITES,
  CREATE_SESSION_ONESHOT_SITE_SCOPE,
  completeForCreateSession,
  createReplayAgentChatCompletions,
} from './createSessionCompletions.ts'
import {
  armCreateReplayLabScopeForTests,
  bindCreateReplayApp,
  createReplayBoundAppId,
  createReplaySettings,
  installCreateReplayLlm,
  installProductRemixReplayForApp,
  isCreateReplayBoundTo,
  loadCreateReplayFixture,
  loadPromoReplayFixture,
  uninstallCreateReplay,
} from './createReplay.ts'
import { CREATE_BRIEF_SYSTEM, defaultCompleteBrief } from './createBrief.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')

const byokSettings = {
  providers: [],
  model: 'test-model',
  baseUrl: 'https://example.invalid/v1',
  apiKey: 'test-key',
  aiTransport: 'byok',
} as ApiSettings

const originalWires = listProtocolWires()

function completionJson(content: string): string {
  return JSON.stringify({
    choices: [
      {
        message: { role: 'assistant', content },
        finish_reason: 'stop',
      },
    ],
  })
}

function fakeWire(content: string, onPost?: () => void): ProtocolWire {
  return {
    id: 'chat_completions',
    legacyKinds: [],
    gatewayProvider: 'chat_completions',
    gatewayPath: '/chat/completions',
    gatewayHeaders: {},
    url: (baseUrl: string) => `${baseUrl}/chat/completions`,
    headers: (apiKey: string) => ({ Authorization: `Bearer ${apiKey}` }),
    post: async () => {
      onPost?.()
      return { status: 200, text: completionJson(content) }
    },
  }
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
  uninstallCreateReplay()
  __setProtocolWiresForTests(originalWires)
})

describe('createSessionCompletions', () => {
  it('lists create oneshot call sites', () => {
    for (const rel of CREATE_SESSION_ONESHOT_SITES) {
      assert.ok(
        readFileSync(join(root, rel), 'utf8').includes('completeForCreateSession'),
        rel,
      )
    }
  })

  it('classifies every oneshot site as session or global', () => {
    const listed = new Set(CREATE_SESSION_ONESHOT_SITES)
    const scoped = new Set(
      Object.keys(CREATE_SESSION_ONESHOT_SITE_SCOPE) as (typeof CREATE_SESSION_ONESHOT_SITES)[number][],
    )
    assert.deepEqual(scoped, listed)
    for (const rel of CREATE_SESSION_ONESHOT_SITES) {
      const scope = CREATE_SESSION_ONESHOT_SITE_SCOPE[rel]
      const src = readFileSync(join(root, rel), 'utf8')
      if (scope === 'global') {
        assert.doesNotMatch(
          src,
          /createSessionAppId/,
          `${rel} is global and must not pass createSessionAppId`,
        )
      } else {
        assert.match(
          src,
          /createSessionAppId|appId:\s*opts\./,
          `${rel} must forward Studio app id into completeForCreateSession`,
        )
      }
    }
  })

  it('bound replay feeds brief oneshot fixture JSON', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    installCreateReplayLlm(fixture)
    armCreateReplayLabScopeForTests()
    armCreateReplayLabScopeForTests()
    const raw = await defaultCompleteBrief({
      messages: [
        { role: 'system', content: CREATE_BRIEF_SYSTEM },
        { role: 'user', content: '目标：记花销' },
      ],
    })
    const parsed = JSON.parse(raw) as { recap?: string }
    assert.equal(parsed.recap, '对照后开始制作')
  })

  it('while replay bound, host chat-shaped calls use wire not brief JSON', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    installCreateReplayLlm(fixture)
    armCreateReplayLabScopeForTests()
    let wireCalled = false
    __setProtocolWiresForTests([
      fakeWire('host-chat-ok', () => {
        wireCalled = true
      }),
    ])
    const out = await chatCompletions({
      settings: byokSettings,
      messages: [{ role: 'user', content: '你好' }],
      capability: 'chat',
      skipPrepare: true,
    })
    assert.equal(wireCalled, true)
    assert.equal(out.message.content, 'host-chat-ok')
    assert.doesNotMatch(String(out.message.content || ''), /"recap"/)
  })

  it('create oneshot uses replay while global chatCompletions does not', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    installCreateReplayLlm(fixture)
    armCreateReplayLabScopeForTests()
    const prevOnline = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: false },
      configurable: true,
      writable: true,
    })
    try {
      const routed = await completeForCreateSession({
        settings: createReplaySettings(),
        messages: [
          { role: 'system', content: CREATE_BRIEF_SYSTEM },
          { role: 'user', content: '记花销' },
        ],
        capability: 'text',
      })
      assert.match(String(routed.message.content || ''), /recap/)
      await assert.rejects(() =>
        chatCompletions({
          settings: byokSettings,
          messages: [{ role: 'user', content: '你好' }],
          capability: 'chat',
          skipPrepare: true,
        }),
      )
    } finally {
      if (prevOnline) Object.defineProperty(globalThis, 'navigator', prevOnline)
      else delete (globalThis as { navigator?: unknown }).navigator
    }
  })

  it('product leave paths uninstall the cassette', () => {
    const launcher = readFileSync(join(here, '../../app/useStudioLauncher.ts'), 'utf8')
    const swipe = readFileSync(join(here, '../../app/HostSwipePage.tsx'), 'utf8')
    assert.match(launcher, /dropSession[\s\S]*bound === appId[\s\S]*uninstallCreateReplay\(\)/)
    assert.match(launcher, /reconcileCreateReplayForStudioOpen\(sessionApp\)/)
    assert.match(swipe, /catch \(err\)[\s\S]*uninstallCreateReplay\(\)/)
  })

  it('binds cassette to one Studio appId', () => {
    installCreateReplayLlm(loadCreateReplayFixture('expense-v1'))
    armCreateReplayLabScopeForTests()
    assert.equal(isCreateReplayBoundTo(undefined), true)
    bindCreateReplayApp('app-remix')
    assert.equal(isCreateReplayBoundTo('app-remix'), true)
    assert.equal(isCreateReplayBoundTo('app-other'), false)
  })

  it('after promo-chain reinstall agent chat stays on cassette (negative live LLM)', async () => {
    installCreateReplayLlm(loadCreateReplayFixture('expense-v1'))
    armCreateReplayLabScopeForTests()
    bindCreateReplayApp('app-first')
    installCreateReplayLlm(loadCreateReplayFixture('expense-v1'))
    armCreateReplayLabScopeForTests()
    assert.equal(createReplayBoundAppId(), null)
    bindCreateReplayApp('app-second')
    let wireCalled = false
    __setProtocolWiresForTests([
      fakeWire('must-not-call-live', () => {
        wireCalled = true
      }),
    ])
    const replayChat = createReplayAgentChatCompletions('app-second')
    assert.ok(replayChat)
    const out = await replayChat!({
      settings: createReplaySettings(),
      messages: [
        {
          role: 'user',
          content: '按这份计划开始做',
        },
      ],
      tools: [
        {
          type: 'function',
          function: { name: 'write_file', description: '', parameters: {} },
        },
      ],
      capability: 'chat',
    })
    assert.equal(wireCalled, false)
    assert.ok(out.message.tool_calls?.length)
  })

  it('chatClient does not import replay registry; replay does not occupy llm.chat', () => {
    const chatSrc = readFileSync(join(here, '../chatClient.ts'), 'utf8')
    const replaySrc = readCreateReplaySource()
    assert.doesNotMatch(chatSrc, /createReplayChatFacade/)
    assert.doesNotMatch(chatSrc, /replayChatRegistry/)
    assert.doesNotMatch(replaySrc, /provide\(HOST_SPACES\.llmChat/)
  })

  it('llm.chat facade does not steal create-session replay routing', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    installCreateReplayLlm(fixture)
    armCreateReplayLabScopeForTests()
    let facadeCalled = false
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'llm-chat-other',
      kind: 'llm-provider',
      space: HOST_SPACES.llmChat,
      provides: [HOST_SPACES.llmChat],
      requires: [],
      layer: 'L0',
      titleKey: 'facade',
      summaryKey: 'facade',
      apply: (ctx) => {
        ctx.provide(HOST_SPACES.llmChat, {
          chatCompletions: async () => {
            facadeCalled = true
            return { status: 200, text: completionJson('facade-wrong') }
          },
        })
      },
    })
    applyHostPlugin('llm-chat-other')
    assert.ok(injectHostSpace(HOST_SPACES.llmChat))

    const out = await completeForCreateSession({
      settings: createReplaySettings(),
      messages: [
        { role: 'system', content: CREATE_BRIEF_SYSTEM },
        { role: 'user', content: '记花销' },
      ],
      capability: 'text',
    })
    assert.equal(facadeCalled, false)
    assert.match(String(out.message.content || ''), /recap/)
  })

  it('product remix cassette serves oneshots only for matching createSessionAppId', async () => {
    const fx = await loadPromoReplayFixture('promo-s3-ledger')
    installProductRemixReplayForApp(fx, 'A', 'promo-s3-ledger')
    let wireCalled = false
    __setProtocolWiresForTests([
      fakeWire('live-oneshot', () => {
        wireCalled = true
      }),
    ])
    const messages = [
      { role: 'system' as const, content: CREATE_BRIEF_SYSTEM },
      { role: 'user' as const, content: '目标：记花销' },
    ]
    const cassetteRaw = await defaultCompleteBrief({
      messages,
      appId: 'A',
    })
    assert.match(cassetteRaw, /recap/)
    assert.equal(wireCalled, false)

    wireCalled = false
    await defaultCompleteBrief({ messages, appId: 'B' })
    assert.equal(wireCalled, true)

    wireCalled = false
    await defaultCompleteBrief({ messages })
    assert.equal(wireCalled, true)
  })

  it('product cassette oneshots only for bound appId (discover with no app uses real path)', async () => {
    const replaySrc = readCreateReplaySource()
    assert.doesNotMatch(replaySrc, /let promoContinue/)
    const fx = await loadPromoReplayFixture('promo-s3-ledger')
    installProductRemixReplayForApp(fx, 'app-ledger', 'promo-s3-ledger')
    let wireCalled = false
    __setProtocolWiresForTests([
      fakeWire('live-discover', () => {
        wireCalled = true
      }),
    ])
    await completeForCreateSession({
      settings: byokSettings,
      messages: [{ role: 'user', content: '再出个点子' }],
      capability: 'text',
      skipPrepare: true,
    })
    assert.equal(wireCalled, true)
    assert.ok(createReplayAgentChatCompletions('app-ledger'))
    assert.equal(createReplayAgentChatCompletions('app-other'), undefined)
    assert.equal(createReplayAgentChatCompletions(undefined), undefined)
  })
})