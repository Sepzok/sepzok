import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { chatCompletions } from '../chatClient.ts'
import {
  applyHostPlugin,
  injectHostSpace,
  isHostSpaceActive,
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
import type { ApiSettings } from '../../types'

const byokSettings = {
  providers: [],
  model: 'test-model',
  baseUrl: 'https://example.invalid/v1',
  apiKey: 'test-key',
  aiTransport: 'byok',
} as ApiSettings

const messages = [{ role: 'user', content: 'hi' }] as const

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

const originalWires = listProtocolWires()

afterEach(() => {
  resetHostPluginRuntimeForTests()
  __setProtocolWiresForTests(originalWires)
})

describe('chatCompletions with a declaration-only llm.chat entry', () => {
  it('a stub facade without chatCompletions does not block the BYOK wire', async () => {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'llm-chat-facade',
      kind: 'llm-provider',
      space: HOST_SPACES.llmChat,
      provides: [HOST_SPACES.llmChat],
      requires: [],
      layer: 'L0',
      titleKey: 'facade',
      summaryKey: 'facade',
    })
    applyHostPlugin('llm-chat-facade')

    // Mirrors the on-device state: space active, impl has no chatCompletions.
    assert.equal(isHostSpaceActive(HOST_SPACES.llmChat), true)
    const impl = injectHostSpace<{ chatCompletions?: unknown }>(
      HOST_SPACES.llmChat,
    )
    assert.equal(impl?.chatCompletions, undefined)

    let wireCalled = false
    __setProtocolWiresForTests([
      fakeWire('wire-ok', () => {
        wireCalled = true
      }),
    ])

    const out = await chatCompletions({
      settings: byokSettings,
      messages: [...messages],
      skipPrepare: true,
    })
    assert.equal(wireCalled, true)
    assert.equal(out.message.content, 'wire-ok')
  })

  it('a facade that really implements chatCompletions still wins over the wire', async () => {
    let facadeCalled = false
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'llm-chat-replay',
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
            return { status: 200, text: completionJson('facade-ok') }
          },
        })
      },
    })
    applyHostPlugin('llm-chat-replay')

    let wireCalled = false
    __setProtocolWiresForTests([
      fakeWire('wire-ok', () => {
        wireCalled = true
      }),
    ])

    const out = await chatCompletions({
      settings: byokSettings,
      messages: [...messages],
      skipPrepare: true,
    })
    assert.equal(facadeCalled, true)
    assert.equal(wireCalled, false)
    assert.equal(out.message.content, 'facade-ok')
  })
})
