import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'

if (typeof globalThis.location === 'undefined') {
  Object.defineProperty(globalThis, 'location', {
    value: { hostname: 'localhost' },
    configurable: true,
  })
}

import {
  assertOfficialCapabilityGranted,
  dispatchOfficialHostOneshot,
  dispatchOfficialHostStream,
  isOfficialHostOneshot,
  isOfficialHostStream,
  runtimeInvokeCapability,
  runtimeInvokeCapabilityStream,
  setOfficialHostInvokeTestHooks,
  takeCumulativeChatDelta,
  unwrapHostChatOneshotResult,
} from './agent.ts'
import {
  HOST_SLOTS,
  registerSlotBackend,
  resetSlotBackendsForTests,
} from '../capability/slots.ts'

const AGENT_SRC = readFileSync(new URL('./agent.ts', import.meta.url), 'utf8')

function grantAll(_principal: string) {
  return Promise.resolve([
    { connectionId: 'sepzok-speech', name: 'speech_recognize' },
    { connectionId: 'sepzok-speech', name: 'speech_synthesis' },
    { connectionId: 'sepzok-llm', name: 'chat_completions' },
  ])
}

function grantNone() {
  return Promise.resolve([])
}

function installTestHooks(opts: {
  granted?: boolean
  invokeGateway?: (...args: unknown[]) => Promise<unknown>
  invokeGatewayStream?: (...args: unknown[]) => {
    cancel: () => void
    done: Promise<string>
  }
} = {}) {
  let gatewayCalls = 0
  let gatewayStreamCalls = 0
  setOfficialHostInvokeTestHooks({
    listCapabilities: opts.granted === false ? grantNone : grantAll,
    resolveConfirm: async () => undefined,
    invokeGateway: (async (...args: unknown[]) => {
      gatewayCalls += 1
      if (opts.invokeGateway) return opts.invokeGateway(...args)
      throw new Error('invokeGatewayCapability should not run for official host invoke')
    }) as never,
    invokeGatewayStream: ((...args: unknown[]) => {
      gatewayStreamCalls += 1
      if (opts.invokeGatewayStream) return opts.invokeGatewayStream(...args)
      throw new Error(
        'invokeGatewayCapabilityStream should not run for official host stream',
      )
    }) as never,
  })
  return {
    gatewayCalls: () => gatewayCalls,
    gatewayStreamCalls: () => gatewayStreamCalls,
  }
}

function registerSpeechAsr(
  invoke: (method: string, params: unknown) => Promise<unknown>,
): void {
  for (const pluginId of [
    'speech-asr',
    'speech-asr-ondevice-light',
    'speech-asr-ondevice-zh',
    'speech-asr-ondevice-multilang',
  ]) {
    registerSlotBackend({
      pluginId,
      slotId: HOST_SLOTS.speechAsr,
      ready: () => true,
      invoke,
    })
  }
}

function registerLlmChat(
  invoke: (method: string, params: unknown) => Promise<unknown>,
): void {
  for (const pluginId of ['llm-local', 'llm-online', 'llm-ondevice-llamacpp']) {
    registerSlotBackend({
      pluginId,
      slotId: HOST_SLOTS.llmChat,
      ready: () => true,
      invoke,
    })
  }
}

describe('official sepzok-speech / sepzok-llm host invoke', () => {
  afterEach(() => {
    resetSlotBackendsForTests()
    setOfficialHostInvokeTestHooks(null)
  })

  it('takeCumulativeChatDelta turns cumulative snapshots into increments', () => {
    const first = takeCumulativeChatDelta('', '你')
    assert.equal(first.delta, '你')
    const second = takeCumulativeChatDelta(first.nextPrev, '你好')
    assert.equal(second.delta, '好')
    assert.deepEqual(
      [first.delta, second.delta],
      ['你', '好'],
      '禁止两次都把全文塞进 onDelta',
    )
  })

  it('authorized ASR oneshot hits the speech.asr slot, not the gateway', async () => {
    const gw = installTestHooks()
    let slotMethod = ''
    let slotAudio = ''
    registerSpeechAsr(async (method, params) => {
      slotMethod = method
      slotAudio = String((params as { audioBase64?: string }).audioBase64 || '')
      return { text: '听清了', utterances: [{ text: '听清了' }] }
    })

    const result = (await runtimeInvokeCapability(
      'demo-app',
      'sepzok-speech',
      'speech_recognize',
      { audioBase64: 'QQ==', format: 'wav' },
    )) as { text?: string }

    assert.equal(slotMethod, 'recognize')
    assert.equal(slotAudio, 'QQ==')
    assert.equal(result.text, '听清了')
    assert.equal(gw.gatewayCalls(), 0)
  })

  it('authorized LLM oneshot hits the llm.chat slot, not the gateway', async () => {
    const gw = installTestHooks()
    let slotMethod = ''
    let slotBody: Record<string, unknown> | undefined
    registerLlmChat(async (method, params) => {
      slotMethod = method
      const p = params as { settings?: unknown; body?: Record<string, unknown> }
      assert.ok(p.settings, 'chatCompletions must pass host settings')
      slotBody = p.body
      return {
        status: 200,
        text: JSON.stringify({
          choices: [{ message: { content: 'pong' } }],
        }),
      }
    })

    const result = (await dispatchOfficialHostOneshot(
      'demo-app',
      'sepzok-llm',
      'chat_completions',
      { body: { messages: [{ role: 'user', content: 'ping' }] } },
    )) as { choices?: Array<{ message?: { content?: string } }> }

    assert.equal(slotMethod, 'chatCompletions')
    assert.equal(result.choices?.[0]?.message?.content, 'pong')
    assert.ok(Array.isArray(slotBody?.messages))
    assert.equal(gw.gatewayCalls(), 0)
    assert.equal(isOfficialHostOneshot('sepzok-llm', 'chat_completions'), true)
    assert.equal(isOfficialHostOneshot('pocket-speech', 'speech_recognize'), true)
    assert.equal(isOfficialHostOneshot('pocket-speech', 'speech_synthesis'), true)
    assert.equal(isOfficialHostStream('pocket-speech', 'speech_recognize'), true)
  })

  it('unwrapHostChatOneshotResult keeps sepzok.ai.chat choices envelope', () => {
    const fromJson = unwrapHostChatOneshotResult({
      status: 200,
      text: JSON.stringify({ choices: [{ message: { content: '你好' } }] }),
    }) as { choices?: Array<{ message?: { content?: string } }> }
    assert.equal(fromJson.choices?.[0]?.message?.content, '你好')

    const fromPlain = unwrapHostChatOneshotResult({
      status: 200,
      text: '你好',
    }) as { choices?: Array<{ message?: { content?: string } }> }
    assert.equal(fromPlain.choices?.[0]?.message?.content, '你好')
  })

  it('unauthorized official invoke is rejected and does not enter the host slot', async () => {
    installTestHooks({ granted: false })
    let asrHits = 0
    let llmHits = 0
    registerSpeechAsr(async () => {
      asrHits += 1
      return { text: 'should-not-run' }
    })
    registerLlmChat(async () => {
      llmHits += 1
      return { text: 'should-not-run' }
    })

    await assert.rejects(
      () =>
        runtimeInvokeCapability('demo-app', 'sepzok-speech', 'speech_recognize', {
          audioBase64: 'QQ==',
        }),
      /未授权/,
    )
    await assert.rejects(
      () =>
        assertOfficialCapabilityGranted(
          'app:demo-app',
          'sepzok-llm',
          'chat_completions',
        ),
      /未授权/,
    )
    assert.equal(asrHits, 0)
    assert.equal(llmHits, 0)
  })

  it('LLM stream converts cumulative onContent into incremental onDelta', async () => {
    installTestHooks()
    registerLlmChat(async (_method, params) => {
      const p = params as {
        onContent?: (cumulative: string) => void
        body?: { stream?: boolean }
      }
      assert.equal(p.body?.stream, true)
      p.onContent?.('你')
      p.onContent?.('你好')
      return { status: 200, text: '你好' }
    })

    const deltas: string[] = []
    let doneText = ''
    const text = await dispatchOfficialHostStream(
      'demo-app',
      'sepzok-llm',
      'chat_completions',
      { body: { messages: [{ role: 'user', content: 'hi' }] } },
      {
        onDelta: (chunk) => {
          deltas.push(chunk)
        },
        onDone: (payload) => {
          doneText = payload.text
        },
      },
    )

    assert.deepEqual(deltas, ['你', '好'])
    assert.equal(doneText, '你好')
    assert.equal(text, '你好')
    assert.notDeepEqual(deltas, ['你', '你好'])
  })

  it('speech stream onDelta is JSON with partial then final', async () => {
    const gw = installTestHooks()
    registerSpeechAsr(async () => ({
      text: '今天晴',
      utterances: [{ text: '今天晴', start: 0 }],
    }))

    const deltas: string[] = []
    const handle = runtimeInvokeCapabilityStream(
      'demo-app',
      'sepzok-speech',
      'speech_recognize',
      { audioBase64: 'QQ==' },
      {
        onDelta: (chunk) => {
          deltas.push(chunk)
        },
      },
    )
    const done = await handle.done
    assert.equal(done, '今天晴')
    assert.equal(deltas.length, 2)
    const partial = JSON.parse(deltas[0]!) as {
      type: string
      text: string
    }
    const finalEv = JSON.parse(deltas[1]!) as {
      type: string
      text: string
      utterances?: unknown[]
    }
    assert.equal(partial.type, 'partial')
    assert.equal(partial.text, '今天晴')
    assert.equal(finalEv.type, 'final')
    assert.equal(finalEv.text, '今天晴')
    assert.ok(Array.isArray(finalEv.utterances))
    assert.equal(gw.gatewayStreamCalls(), 0)
  })

  it('non-official connections still call the gateway', async () => {
    let gatewayName = ''
    let gatewayConnection = ''
    installTestHooks({
      invokeGateway: async (_principal, connectionId, name) => {
        gatewayConnection = typeof connectionId === 'string' ? connectionId : ''
        gatewayName = typeof name === 'string' ? name : ''
        return { result: { text: 'slm-ok' } }
      },
    })

    const result = (await runtimeInvokeCapability(
      'demo-app',
      'sepzok-reply',
      'chat_completions',
      { body: { messages: [{ role: 'user', content: 'hi' }] } },
    )) as { text?: string }

    assert.equal(gatewayConnection, 'sepzok-reply')
    assert.equal(gatewayName, 'chat_completions')
    assert.equal(result.text, 'slm-ok')
    assert.equal(isOfficialHostOneshot('sepzok-reply', 'chat_completions'), false)
    assert.equal(isOfficialHostStream('sepzok-reply', 'chat_completions'), false)
  })

  it('source: official branches do not fall back to the gateway', () => {
    assert.match(AGENT_SRC, /assertOfficialCapabilityGranted/)
    assert.match(AGENT_SRC, /dispatchOfficialHostOneshot/)
    assert.match(AGENT_SRC, /dispatchOfficialHostStream/)
    const ensureAt = AGENT_SRC.indexOf('ensureTaskKeepAliveNotificationPermission')
    const acquireAt = AGENT_SRC.indexOf("acquireTaskKeepAlive('ai-stream')")
    assert.ok(ensureAt >= 0, 'official stream must request notification permission')
    assert.ok(acquireAt > ensureAt, 'permission must be requested before FGS acquire')
    assert.match(AGENT_SRC, /invokeGatewayForRuntime/)
    assert.match(AGENT_SRC, /invokeGatewayStreamForRuntime/)
    assert.ok(
      AGENT_SRC.includes('isOfficialHostOneshot(connectionId, name)'),
      'oneshot must branch official connections before gateway',
    )
    assert.ok(
      AGENT_SRC.includes('isOfficialHostStream(connectionId, name)'),
      'stream must branch official connections before gateway',
    )
  })
})
