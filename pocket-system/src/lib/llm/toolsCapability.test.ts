import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ApiSettings } from '../../types'
import {
  createByokProvider,
  createOfficialProvider,
  DEFAULT_BYOK_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import { providerSupportsTools } from './toolsCapability.ts'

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

describe('providerSupportsTools', () => {
  it('default byok / official models advertise tool_use', () => {
    const byok = createByokProvider({})
    assert.equal(
      providerSupportsTools(
        base({
          providers: [createOfficialProvider(['fixture-official']), byok],
        }),
      ),
      true,
    )
    const official = createOfficialProvider(['fixture-official'])
    assert.equal(
      providerSupportsTools(
        base({
          aiTransport: 'pocket_proxy',
          model: official.models[0].id,
          providers: [official, byok],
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

  it('supportsTools false overrides language grandfather', () => {
    const byok = createByokProvider({})
    byok.models = byok.models.map((m) => ({
      ...m,
      categories: ['language'],
      supportsTools: false,
    }))
    const modelId = byok.models[0]!.id
    const binding = { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId }
    assert.equal(
      providerSupportsTools(
        base({
          model: modelId,
          providers: [createOfficialProvider(['fixture-official']), byok],
          effortBindings: {
            turbo: binding,
            standard: binding,
            siege: binding,
            uncapped: binding,
          },
        }),
      ),
      false,
    )
  })

  it('language-only without tool_use still true (legacy)', () => {
    const byok = createByokProvider({})
    byok.models = byok.models.map((m) => ({
      ...m,
      categories: ['language'],
      supportsTools: undefined,
    }))
    assert.equal(
      providerSupportsTools(base({ providers: [createOfficialProvider(['fixture-official']), byok] })),
      true,
    )
  })

  it('embedding-only categories are false', () => {
    const byok = createByokProvider({})
    byok.models = [
      {
        id: 'embed-1',
        billingEnabled: true,
        billingMethod: 'cny_token',
        categories: ['embedding'],
      },
    ]
    assert.equal(
      providerSupportsTools(
        base({
          model: 'embed-1',
          providers: [createOfficialProvider(['fixture-official']), byok],
          effortBindings: {
            turbo: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'embed-1' },
            standard: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'embed-1',
            },
            siege: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'embed-1' },
            uncapped: {
              providerId: DEFAULT_BYOK_PROVIDER_ID,
              modelId: 'embed-1',
            },
          },
        }),
      ),
      false,
    )
  })

  it('legacy settings without providers stay true', () => {
    assert.equal(providerSupportsTools(base()), true)
  })
})
