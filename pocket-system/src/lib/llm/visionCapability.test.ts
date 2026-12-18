import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ApiSettings } from '../../types'
import {
  createByokProvider,
  createOfficialProvider,
  DEFAULT_BYOK_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_SMOLLM_135M_ID,
} from './ondevice/ids.ts'
import { providerSupportsVision } from './visionCapability.ts'

function base(partial: Partial<ApiSettings> = {}): ApiSettings {
  return {
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'sk-test',
    model: 'deepseek-v4-flash',
    aiTransport: 'byok',
    providers: [],
    effortBindings: {
      turbo: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-v4-flash' },
      standard: {
        providerId: DEFAULT_BYOK_PROVIDER_ID,
        modelId: 'deepseek-v4-flash',
      },
      siege: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-v4-flash' },
      uncapped: {
        providerId: DEFAULT_BYOK_PROVIDER_ID,
        modelId: 'deepseek-v4-flash',
      },
    },
    ...partial,
  }
}

describe('providerSupportsVision', () => {
  it('official model with visual_understanding is true', () => {
    const official = createOfficialProvider(['fixture-official'])
    assert.equal(
      providerSupportsVision(
        base({
          aiTransport: 'pocket_proxy',
          model: official.models[0].id,
          providers: [official, createByokProvider({})],
          effortBindings: {
            turbo: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: official.models[0].id,
            },
            standard: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: official.models[0].id,
            },
            siege: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: official.models[0].id,
            },
            uncapped: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: official.models[0].id,
            },
          },
        }),
      ),
      true,
    )
  })

  it('deepseek byok flash supports vision', () => {
    const byok = createByokProvider({})
    assert.equal(
      providerSupportsVision(
        base({
          model: 'deepseek-flash',
          providers: [createOfficialProvider(['fixture-official']), byok],
          effortBindings: {
            turbo: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'deepseek-flash',
            },
            standard: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'deepseek-flash',
            },
            siege: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'deepseek-flash',
            },
            uncapped: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'deepseek-flash',
            },
          },
        }),
      ),
      true,
    )
  })

  it('deepseek pro is false', () => {
    const byok = createByokProvider({})
    assert.equal(
      providerSupportsVision(
        base({
          model: 'deepseek-v4-pro',
          providers: [createOfficialProvider(['fixture-official']), byok],
          effortBindings: {
            turbo: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'deepseek-v4-pro',
            },
            standard: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'deepseek-v4-pro',
            },
            siege: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'deepseek-v4-pro',
            },
            uncapped: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'deepseek-v4-pro',
            },
          },
        }),
      ),
      false,
    )
  })

  it('legacy pocket_proxy without providers stays true', () => {
    assert.equal(
      providerSupportsVision(
        base({ aiTransport: 'pocket_proxy', model: 'qwen3.5-flash' }),
      ),
      true,
    )
  })

  it('on-device Qwen vision is true even if standard binding is DeepSeek', () => {
    const byok = createByokProvider({})
    assert.equal(
      providerSupportsVision(
        base({
          aiTransport: 'ondevice',
          capability: 'slm',
          model: ONDEVICE_MODEL_QWEN35_08B_ID,
          providers: [createOfficialProvider(['fixture-official']), byok],
        }),
      ),
      true,
    )
  })

  it('on-device text-only pack is false', () => {
    assert.equal(
      providerSupportsVision(
        base({
          aiTransport: 'ondevice',
          capability: 'slm',
          model: ONDEVICE_MODEL_SMOLLM_135M_ID,
        }),
      ),
      false,
    )
  })

  it('other byok chat_completions defaults false', () => {
    assert.equal(
      providerSupportsVision(
        base({
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o',
        }),
      ),
      false,
    )
  })
})
