import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  DEFAULT_BYOK_PROVIDER_ID,
  ONDEVICE_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import {
  formatAiProviderTestFail,
  formatAiProviderTestOk,
  invokeOfficialOrByokProviderTest,
  llmTestRoute,
  pickProviderTestModel,
  providerIdForLlmHostPlugin,
  resolveAiProviderTestAvailability,
  settingsForProviderTest,
} from './providerTest.ts'
import type { ApiSettings } from '../../types.ts'

function baseSettings(providers: ApiSettings['providers']): ApiSettings {
  return {
    baseUrl: '',
    apiKey: '',
    model: 'deepseek-v4-flash',
    providers,
    aiTransport: 'byok',
  } as ApiSettings
}

describe('providerTest', () => {
  it('builds BYOK test settings from provider + model override', () => {
    const byok = createByokProvider({
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      models: ['m1', 'm2'],
    })
    const snap = settingsForProviderTest(baseSettings([byok]), byok.id, 'm2')
    assert.equal(snap.aiTransport, 'byok')
    assert.equal(snap.model, 'm2')
    assert.equal(snap.baseUrl, 'https://api.example.com/v1')
    assert.equal(snap.apiKey, 'sk-test')
  })

  it('builds official proxy test settings', () => {
    const official = createOfficialProvider(['fixture-official'])
    const snap = settingsForProviderTest(baseSettings([official]), official.id)
    assert.equal(snap.aiTransport, 'pocket_proxy')
    assert.equal(snap.apiKey, '')
  })

  it('builds ondevice test settings and injects provider', () => {
    const snap = settingsForProviderTest(
      baseSettings([]),
      ONDEVICE_PROVIDER_ID,
      'qwen35-08b',
    )
    assert.equal(snap.aiTransport, 'ondevice')
    assert.equal(snap.model, 'qwen35-08b')
    assert.ok(snap.providers.some((p) => p.id === ONDEVICE_PROVIDER_ID))
  })

  it('blocks BYOK without api key', () => {
    const byok = createByokProvider({ apiKey: '', baseUrl: 'https://x/v1' })
    const avail = resolveAiProviderTestAvailability(baseSettings([byok]), byok.id)
    assert.equal(avail.ready, false)
    assert.match(avail.blocked || '', /API Key|connect AI|连接 AI/i)
  })

  it('maps llm host plugins to provider ids', () => {
    const byok = createByokProvider({ id: DEFAULT_BYOK_PROVIDER_ID })
    const settings = baseSettings([byok, createOfficialProvider(['fixture-official']), createOnDeviceProvider()])
    assert.equal(providerIdForLlmHostPlugin(settings, 'llm-local'), DEFAULT_BYOK_PROVIDER_ID)
    assert.equal(
      providerIdForLlmHostPlugin(settings, 'llm-online'),
      POCKET_OFFICIAL_PROVIDER_ID,
    )
    assert.equal(
      providerIdForLlmHostPlugin(settings, 'llm-ondevice-llamacpp'),
      ONDEVICE_PROVIDER_ID,
    )
  })

  it('pickProviderTestModel prefers explicit id', () => {
    const byok = createByokProvider({ models: ['a', 'b'] })
    assert.equal(pickProviderTestModel(byok, 'b'), 'b')
    assert.equal(pickProviderTestModel(byok), 'a')
  })

  it('routes official tests through cloud, BYOK through direct, on-device locally', () => {
    const official = createOfficialProvider(['fixture-official'])
    const byok = createByokProvider({ apiKey: 'sk-test', baseUrl: 'https://x/v1' })
    assert.equal(llmTestRoute(official.id), 'cloud')
    assert.equal(llmTestRoute(byok.id), 'direct')
    assert.equal(llmTestRoute(ONDEVICE_PROVIDER_ID), 'ondevice')
  })

  it('official and BYOK tests use testConnection, not the gateway', async () => {
    const official = createOfficialProvider(['fixture-official'])
    const snap = settingsForProviderTest(baseSettings([official]), official.id)
    let testCalls = 0
    const text = await invokeOfficialOrByokProviderTest(snap, {
      testConnection: async (settings) => {
        testCalls += 1
        assert.equal(settings.model, snap.model)
        return 'ok'
      },
    })
    assert.equal(text, 'ok')
    assert.equal(testCalls, 1)
  })

  it('does not fall back to a gateway path when testConnection throws', async () => {
    const byok = createByokProvider({
      apiKey: 'sk-test',
      baseUrl: 'https://x/v1',
      models: ['m1'],
    })
    const snap = settingsForProviderTest(baseSettings([byok]), byok.id)
    await assert.rejects(
      () =>
        invokeOfficialOrByokProviderTest(snap, {
          testConnection: async () => {
            throw new Error('cloud down')
          },
        }),
      /cloud down/,
    )
  })

  it('does not pair the gateway or invoke sepzok-llm for official tests', () => {
    const src = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'providerTest.ts'),
      'utf8',
    )
    assert.match(src, /testConnection/)
    assert.doesNotMatch(src, /ensureGatewayPaired/)
    assert.doesNotMatch(src, /invokeHostChatCompletions/)
    assert.doesNotMatch(src, /syncHostLlmToGateway/)
  })

  it('includes the model id in test banners', () => {
    assert.match(formatAiProviderTestOk('qwen3.5-flash', 'ok'), /qwen3.5-flash/)
    assert.match(formatAiProviderTestFail('qwen3.5-flash', 'timeout'), /qwen3.5-flash/)
    assert.match(formatAiProviderTestFail('qwen3.5-flash', 'timeout'), /timeout/)
  })

  it('on-device trial requires a real reply instead of connectionOk', () => {
    const src = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'providerTest.ts'),
      'utf8',
    )
    const trial = src.slice(src.indexOf('const chatOnDevice = deps.chatOnDevice'))
    const trialBody = trial.slice(0, trial.indexOf('return invokeOfficialOrByokProviderTest'))
    assert.match(trialBody, /requireOnDeviceChatReply/)
    assert.match(trialBody, /ONDEVICE_PROVIDER_TEST_MAX_TOKENS/)
    assert.doesNotMatch(trialBody, /connectionOk/)
    assert.doesNotMatch(trialBody, /maxTokens:\s*8\b/)
  })
})
