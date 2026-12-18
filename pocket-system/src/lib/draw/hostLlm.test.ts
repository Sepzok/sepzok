import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { ApiSettings } from '../../types'
import {
  createByokProvider,
  createOfficialProvider,
  normalizeEffortBindings,
  POCKET_OFFICIAL_PROVIDER_ID,
} from '../llm/aiProviders.ts'
import { configSetsFromEffortBindings } from '../llm/configSets.ts'
import {
  isDrawHostLlmReady,
  toDrawHostApiMessages,
} from './hostLlm.ts'

function officialSettings(): ApiSettings {
  const official = createOfficialProvider(['fixture-official'])
  const effortBindings = {
    turbo: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: official.models[0]!.id },
    standard: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: official.models[0]!.id },
    siege: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: official.models[0]!.id },
    uncapped: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: official.models[0]!.id },
  }
  return {
    providers: [official],
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    baseUrl: '',
    apiKey: '',
    model: official.models[0]!.id,
    aiTransport: 'pocket_proxy',
  }
}

function emptyByokSettings(): ApiSettings {
  const byok = createByokProvider({
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    models: ['deepseek-v4-flash'],
  })
  const effortBindings = normalizeEffortBindings(null, [byok])
  return {
    providers: [byok],
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    baseUrl: byok.baseUrl || '',
    apiKey: '',
    model: 'deepseek-v4-flash',
    aiTransport: 'byok',
  }
}

describe('draw host LLM', () => {
  it('is not ready on official settings without a cloud session', () => {
    assert.equal(isDrawHostLlmReady(officialSettings()), false)
  })

  it('is not ready when BYOK has no Key', () => {
    assert.equal(isDrawHostLlmReady(emptyByokSettings()), false)
  })

  it('DrawView wires host chat instead of raw apiKey', () => {
    const view = readFileSync(
      path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        '../capability/drawScreen.assembled.tsx',
      ),
      'utf8',
    )
    assert.match(view, /runDrawHostChat/)
    assert.match(view, /chatCompletions/)
    assert.match(view, /llmReady/)
    assert.doesNotMatch(view, /settings\.apiKey/)
  })

  it('maps tool rows for the host chat adapter', () => {
    const mapped = toDrawHostApiMessages([
      { role: 'system', content: 'sys' },
      { role: 'user', content: '圆形红图标' },
      {
        role: 'assistant',
        content: '',
        tool_calls: [
          {
            id: 'c1',
            type: 'function',
            function: { name: 'shape_add', arguments: '{}' },
          },
        ],
      },
      { role: 'tool', tool_call_id: 'c1', content: 'ok' },
    ])
    assert.equal(mapped[0]?.role, 'system')
    assert.equal(mapped[3]?.role, 'tool')
    if (mapped[3]?.role === 'tool') {
      assert.equal(mapped[3].tool_call_id, 'c1')
    }
    if (mapped[2]?.role === 'assistant') {
      assert.equal(mapped[2].tool_calls?.[0]?.function.name, 'shape_add')
      assert.equal(mapped[2].content, null)
    }
  })
})
