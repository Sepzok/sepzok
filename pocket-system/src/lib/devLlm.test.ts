import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createByokProvider, createOfficialProvider } from './llm/aiProviders.ts'
import { configSetsFromEffortBindings } from './llm/configSets.ts'
import {
  maybeApplyDevLlmKey,
  maybeApplyNativeDevLlmKey,
  settingsWithDevLlm,
} from './devLlm.ts'
import type { ApiSettings } from '../types'

const llm = {
  apiKey: 'sk-test-key-not-real-000000',
  baseUrl: 'https://api.deepseek.com/v1/',
  model: 'deepseek-v4-flash',
}

function blankSettings(): ApiSettings {
  const providers = [
    createOfficialProvider(),
    createByokProvider({ apiKey: '' }),
  ]
  const effortBindings: ApiSettings['effortBindings'] = {
    turbo: { providerId: 'pocket_official', modelId: 'deepseek-flash' },
    standard: { providerId: 'pocket_official', modelId: 'deepseek-flash' },
    siege: { providerId: 'pocket_official', modelId: 'deepseek-flash' },
    uncapped: { providerId: 'pocket_official', modelId: 'deepseek-flash' },
  }
  return {
    providers,
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    aiTransport: 'pocket_proxy',
  } as ApiSettings
}

describe('settingsWithDevLlm', () => {
  it('writes the DeepSeek key and replaces a different saved key', () => {
    const filled = settingsWithDevLlm(blankSettings(), llm)
    assert.ok(filled)
    const provider = filled!.providers.find((p) => p.id === 'byok_deepseek')
    assert.equal(provider?.apiKey, llm.apiKey)
    assert.equal(provider && 'baseUrl' in provider ? provider.baseUrl : '', 'https://api.deepseek.com/v1')
    assert.equal(filled!.aiTransport, 'pocket_proxy')

    const replaced = settingsWithDevLlm(filled!, {
      ...llm,
      apiKey: 'sk-other-key-should-win-0000',
    })
    assert.equal(
      replaced!.providers.find((p) => p.id === 'byok_deepseek')?.apiKey,
      'sk-other-key-should-win-0000',
    )
    assert.equal(settingsWithDevLlm(replaced!, {
      ...llm,
      apiKey: 'sk-other-key-should-win-0000',
    }), null)
  })

  it('skips a non-loopback page', async () => {
    const result = await maybeApplyDevLlmKey({
      dev: true,
      hostname: 'example.com',
      fetch: async () => {
        throw new Error('must not fetch')
      },
    })
    assert.equal(result, 'skipped')
  })

  it('applies BYOK from native llm payload', async () => {
    let written: ApiSettings | null = null
    const result = await maybeApplyNativeDevLlmKey({
      readNative: () => llm,
      readSettings: blankSettings,
      writeSettings: (s) => {
        written = s
      },
    })
    assert.equal(result, 'applied')
    assert.equal(
      written!.providers.find((p) => p.id === 'byok_deepseek')?.apiKey,
      llm.apiKey,
    )
    assert.equal(
      await maybeApplyNativeDevLlmKey({
        readNative: () => null,
        readSettings: blankSettings,
        writeSettings: () => {
          throw new Error('must not write')
        },
      }),
      'missing',
    )
  })
})