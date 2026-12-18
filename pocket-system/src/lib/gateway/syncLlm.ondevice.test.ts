import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  hostLlmUsesProxy,
  resolveLlmSyncPrereq,
} from './syncLlm.ts'
import { hostLlmUsesOnDevice as usesOnDevice } from '../llm/aiProviders.ts'
import type { ApiSettings } from '../../types.ts'
import { ONDEVICE_PROVIDER_ID } from '../llm/ondevice/ids.ts'

function settings(partial: Partial<ApiSettings>): ApiSettings {
  return {
    baseUrl: '',
    apiKey: '',
    model: 'qwen35-08b',
    effortBindings: {
      turbo: { providerId: ONDEVICE_PROVIDER_ID, modelId: 'qwen35-08b' },
      standard: { providerId: ONDEVICE_PROVIDER_ID, modelId: 'qwen35-08b' },
      siege: { providerId: ONDEVICE_PROVIDER_ID, modelId: 'qwen35-08b' },
      uncapped: { providerId: ONDEVICE_PROVIDER_ID, modelId: 'qwen35-08b' },
    },
    providers: [
      {
        id: ONDEVICE_PROVIDER_ID,
        kind: 'ondevice',
        name: '设备内模型',
        models: [{ id: 'qwen35-08b', billingEnabled: false, billingMethod: 'cloud_quota' }],
      },
    ],
    aiTransport: 'ondevice',
    ...partial,
  } as ApiSettings
}

describe('hostLlmUsesOnDevice', () => {
  it('is true for ondevice standard binding', () => {
    assert.equal(usesOnDevice(settings({})), true)
  })

  it('is false for BYOK without ondevice transport', () => {
    assert.equal(
      usesOnDevice(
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
              baseUrl: 'https://api.example.com/v1',
              apiKey: 'sk',
              models: [{ id: 'x', billingEnabled: true, billingMethod: 'cny_token' }],
            },
          ],
        }),
      ),
      false,
    )
  })
})

describe('resolveLlmSyncPrereq never treats on-device as an LLM backend', () => {
  it('needs a BYOK key when official proxy is off', () => {
    assert.deepEqual(
      resolveLlmSyncPrereq({
        paired: true,
        useProxy: false,
        cloudEnabled: false,
        apiBase: null,
        session: null,
        baseUrl: '',
        apiKey: '',
      }),
      { ready: false, reason: 'byok_missing_base_url' },
    )
  })

  it('proxy and ondevice are mutually exclusive in hostLlmUsesProxy', () => {
    assert.equal(hostLlmUsesProxy(settings({})), false)
  })
})
