import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import {
  hostDialogueModel,
  hostLlmUsesProxy,
  hostStandardChatModel,
  officialGatewayDefaultModel,
  officialGatewayLabel,
  resolveLlmSyncPrereq,
} from './syncLlm.ts'
import type { ApiSettings } from '../../types.ts'

function settings(partial: Partial<ApiSettings> & { providers?: ApiSettings['providers'] }): ApiSettings {
  return {
    baseUrl: '',
    apiKey: '',
    model: 'qwen3.5-flash',
    effortBindings: {
      turbo: { providerId: 'official', modelId: 'qwen3.5-flash' },
      standard: { providerId: 'official', modelId: 'qwen3.5-flash' },
      siege: { providerId: 'official', modelId: 'qwen3.5-flash' },
      uncapped: { providerId: 'official', modelId: 'qwen3.5-flash' },
    },
    providers: [
      {
        id: 'official',
        kind: 'pocket_official',
        name: 'Official',
        models: [],
      },
    ],
    ...partial,
  } as ApiSettings
}

describe('hostLlmUsesProxy', () => {
  afterEach(() => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
  })

  it('is true for official standard binding', () => {
    assert.equal(hostLlmUsesProxy(settings({}), true), true)
  })

  it('is true when aiTransport is pocket_proxy', () => {
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
    assert.equal(
      hostLlmUsesProxy(
        settings({
          aiTransport: 'pocket_proxy',
          effortBindings: {
            turbo: { providerId: 'byok', modelId: 'x' },
            standard: { providerId: 'byok', modelId: 'x' },
            siege: { providerId: 'byok', modelId: 'x' },
            uncapped: { providerId: 'byok', modelId: 'x' },
          },
          providers: [
            {
              id: 'byok',
              kind: 'chat_completions',
              name: 'BYOK',
              models: [],
            },
          ],
        }),
        true,
      ),
      true,
    )
  })

  it('is false for pocket_proxy when the compile flag is missing', () => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
    assert.equal(
      hostLlmUsesProxy(
        settings({
          aiTransport: 'pocket_proxy',
          effortBindings: {
            turbo: { providerId: 'byok', modelId: 'x' },
            standard: { providerId: 'byok', modelId: 'x' },
            siege: { providerId: 'byok', modelId: 'x' },
            uncapped: { providerId: 'byok', modelId: 'x' },
          },
          providers: [
            {
              id: 'byok',
              kind: 'chat_completions',
              name: 'BYOK',
              models: [],
            },
          ],
        }),
        true,
      ),
      false,
    )
  })

  it('is false for BYOK without proxy transport', () => {
    assert.equal(
      hostLlmUsesProxy(
        settings({
          aiTransport: 'byok',
          effortBindings: {
            turbo: { providerId: 'byok', modelId: 'x' },
            standard: { providerId: 'byok', modelId: 'x' },
            siege: { providerId: 'byok', modelId: 'x' },
            uncapped: { providerId: 'byok', modelId: 'x' },
          },
          providers: [
            {
              id: 'byok',
              kind: 'chat_completions',
              name: 'BYOK',
              models: [],
            },
          ],
        }),
      ),
      false,
    )
  })
})

describe('resolveLlmSyncPrereq', () => {
  const proxyReady = {
    paired: true,
    useProxy: true,
    cloudEnabled: true,
    apiBase: 'https://api.example.com',
    session: 'tok',
    baseUrl: '',
    apiKey: '',
  }

  const byokReady = {
    paired: true,
    useProxy: false,
    cloudEnabled: false,
    apiBase: null,
    session: null,
    baseUrl: 'https://api.deepseek.com',
    apiKey: 'sk-test',
  }

  it('ready for official proxy when paired + cloud + session', () => {
    assert.deepEqual(resolveLlmSyncPrereq(proxyReady), { ready: true })
  })

  it('ready for BYOK when paired + baseUrl + apiKey', () => {
    assert.deepEqual(resolveLlmSyncPrereq(byokReady), { ready: true })
  })

  it('skips not_paired', () => {
    assert.deepEqual(resolveLlmSyncPrereq({ ...proxyReady, paired: false }), {
      ready: false,
      reason: 'not_paired',
    })
  })

  it('skips official when not logged in', () => {
    assert.deepEqual(resolveLlmSyncPrereq({ ...proxyReady, session: '' }), {
      ready: false,
      reason: 'proxy_not_logged_in',
    })
  })

  it('skips BYOK when api key empty', () => {
    assert.deepEqual(resolveLlmSyncPrereq({ ...byokReady, apiKey: '  ' }), {
      ready: false,
      reason: 'byok_missing_api_key',
    })
  })
})

describe('official gateway connection fields', () => {
  it('uses the live official name and does not invent a Qwen catalog id', () => {
    assert.match(officialGatewayLabel(), /随造官方|Sepzok Official/)
    assert.equal(officialGatewayDefaultModel(''), '')
    assert.equal(officialGatewayDefaultModel('  glm-5-2-260617  '), 'glm-5-2-260617')
    const src = readFileSync(new URL('./syncLlm.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(src, /qwen3\.5-flash/)
    assert.doesNotMatch(src, /Pocket LLM/)
  })

  it('reads the host standard chat model from the live binding', () => {
    assert.equal(
      hostStandardChatModel({
        model: 'settings-model',
        effortBindings: {
          standard: { providerId: 'byok', modelId: ' binding-model ' },
        },
      } as ApiSettings),
      'binding-model',
    )
    assert.equal(
      hostStandardChatModel({ model: ' settings-model ' } as ApiSettings),
      'settings-model',
    )
    assert.equal(hostStandardChatModel({ model: '' } as ApiSettings), '')
  })

  it('reads the dialogue model from chat bindings, not the plus-page Studio model', () => {
    assert.equal(
      hostDialogueModel({
        aiTransport: 'pocket_proxy',
        model: 'plus-page',
        effortBindings: {
          standard: { providerId: 'pocket_official', modelId: 'plus-page' },
        },
        configSets: {
          local: {
            name: '本地',
            isDefault: true,
            bindings: {
              chat: {
                standard: { providerId: 'pocket_official', modelId: ' dialogue ' },
              },
            },
          },
        },
      } as unknown as ApiSettings),
      'dialogue',
    )
  })
})
