import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import type { ApiSettings } from '../../../src/types.ts'
import { DEEPSEEK_FLASH_MODEL, DEEPSEEK_PRO_MODEL } from '../../../src/lib/llm/presets.generated.ts'
import { WEB_SEARCH_NOT_SHIPPED } from '../../../src/lib/webSearch/shipped.ts'
import { hostWebSearch } from '../../../src/lib/webSearch/host.ts'
import { resolveWebSearchEngine } from '../../../src/lib/webSearch/resolve.ts'
import { parseDeepSeekSearchHits } from './deepseekParse.ts'
import { registerEngine } from './register.ts'

function settings(partial: {
  modelId: string
  apiKey?: string
  kind?: 'chat_completions' | 'pocket_official'
  aiTransport?: ApiSettings['aiTransport']
}): ApiSettings {
  return {
    aiTransport: partial.aiTransport ?? 'byok',
    providers: [
      {
        id: partial.kind === 'pocket_official' ? 'pocket_official' : 'byok_deepseek',
        kind: partial.kind ?? 'chat_completions',
        name: 'DeepSeek',
        apiKey: partial.apiKey ?? 'sk-test',
        baseUrl: 'https://api.deepseek.com/v1',
        models: [{ id: partial.modelId, label: partial.modelId }],
      },
    ],
    effortBindings: {
      standard: {
        providerId: partial.kind === 'pocket_official' ? 'pocket_official' : 'byok_deepseek',
        modelId: partial.modelId,
      },
    },
  } as ApiSettings
}

before(() => {
  registerEngine()
})

describe('resolveWebSearchEngine with the DeepSeek plugin', () => {
  it('uses DeepSeek when dialogue is Pro on a BYOK key', () => {
    assert.equal(resolveWebSearchEngine(settings({ modelId: DEEPSEEK_PRO_MODEL })), 'deepseek')
  })

  it('keeps Flash on Sepzok Cloud because that model ignores web_search', () => {
    assert.equal(resolveWebSearchEngine(settings({ modelId: DEEPSEEK_FLASH_MODEL })), 'wsa')
  })

  it('keeps official cloud dialogue on Sepzok Cloud', () => {
    assert.equal(
      resolveWebSearchEngine(
        settings({
          modelId: DEEPSEEK_PRO_MODEL,
          kind: 'pocket_official',
          aiTransport: 'pocket_proxy',
        }),
      ),
      'wsa',
    )
  })

  it('still selects DeepSeek when the Pro key is empty', () => {
    assert.equal(
      resolveWebSearchEngine(settings({ modelId: DEEPSEEK_PRO_MODEL, apiKey: '' })),
      'deepseek',
    )
  })

  it('lets Studio Pro search DeepSeek while dialogue stays on Sepzok Cloud', () => {
    const api = settings({ modelId: DEEPSEEK_PRO_MODEL })
    api.configSets = {
      local: {
        id: 'local',
        isDefault: true,
        bindings: {
          chat: {
            standard: {
              providerId: 'byok_deepseek',
              modelId: DEEPSEEK_FLASH_MODEL,
            },
          },
        },
      },
    } as ApiSettings['configSets']
    assert.equal(resolveWebSearchEngine(api, 'dialogue'), 'wsa')
    assert.equal(resolveWebSearchEngine(api, 'studio'), 'deepseek')
  })
})

describe('parseDeepSeekSearchHits', () => {
  it('reads web_search_call sources and url citations', () => {
    const hits = parseDeepSeekSearchHits(
      {
        output: [
          {
            type: 'web_search_call',
            action: {
              type: 'search',
              sources: [{ url: 'https://a.example/1', title: 'A', snippet: '甲' }],
            },
          },
          {
            type: 'message',
            content: [
              {
                type: 'output_text',
                text: '见链接',
                annotations: [
                  { type: 'url_citation', url: 'https://b.example/2', title: 'B' },
                  { type: 'url_citation', url: 'https://a.example/1', title: 'dup' },
                ],
              },
            ],
          },
        ],
      },
      8,
    )
    assert.deepEqual(
      hits.map((h) => h.url),
      ['https://a.example/1', 'https://b.example/2'],
    )
    assert.equal(hits[0]?.snippet, '甲')
  })

  it('does not scrape assistant prose', () => {
    assert.deepEqual(
      parseDeepSeekSearchHits(
        {
          output: [
            {
              type: 'message',
              content: [{ type: 'output_text', text: 'https://not-a-citation.example' }],
            },
          ],
        },
        8,
      ),
      [],
    )
  })
})

describe('hostWebSearch with the DeepSeek plugin', () => {
  const globals = globalThis as Record<string, unknown>
  const previous = Object.getOwnPropertyDescriptor(globals, '__sepzokShipping')
  before(() => {
    globals.__sepzokShipping = { capabilities: { 'web.search': 'on' } }
  })
  after(() => {
    if (previous) Object.defineProperty(globals, '__sepzokShipping', previous)
    else delete globals.__sepzokShipping
  })

  it('rejects search before calling either provider when the channel omits it', async () => {
    const enabled = globals.__sepzokShipping
    globals.__sepzokShipping = { capabilities: {} }
    try {
      await assert.rejects(
        hostWebSearch(
          { body: { query: '随造' } },
          {
            principal: 'host',
            settings: settings({ modelId: DEEPSEEK_PRO_MODEL }),
            fetchImpl: async () => assert.fail('unexpected DeepSeek request'),
            invoke: async () => assert.fail('unexpected cloud request'),
          },
        ),
        { message: WEB_SEARCH_NOT_SHIPPED },
      )
    } finally {
      globals.__sepzokShipping = enabled
    }
  })

  it('calls DeepSeek and does not call the cloud route', async () => {
    let invoked = false
    const doc = await hostWebSearch(
      { body: { query: '随造', count: 2 } },
      {
        principal: 'agent',
        settings: settings({ modelId: DEEPSEEK_PRO_MODEL }),
        invoke: () => {
          invoked = true
          throw new Error('wsa should not run')
        },
        fetchImpl: async (_url, init) => {
          const body = JSON.parse(String(init?.body))
          assert.equal(body.model, DEEPSEEK_PRO_MODEL)
          assert.deepEqual(body.tools, [{ type: 'web_search' }])
          assert.equal(body.input, '随造')
          return new Response(
            JSON.stringify({
              output: [
                {
                  type: 'web_search_call',
                  action: {
                    sources: [
                      { url: 'https://a.example', title: 'A' },
                      { url: 'https://b.example', title: 'B' },
                      { url: 'https://c.example', title: 'C' },
                    ],
                  },
                },
              ],
            }),
            { status: 200 },
          )
        },
      },
    )
    assert.equal(invoked, false)
    assert.equal(doc.provider, 'deepseek')
    assert.equal(doc.results.length, 2)
  })

  it('fails when the Pro key is missing and does not call Sepzok Cloud', async () => {
    let invoked = false
    await assert.rejects(
      () =>
        hostWebSearch(
          { query: '随造' },
          {
            principal: 'app:demo',
            settings: settings({ modelId: DEEPSEEK_PRO_MODEL, apiKey: '  ' }),
            invoke: () => {
              invoked = true
              throw new Error('wsa should not run')
            },
          },
        ),
      /API Key/,
    )
    assert.equal(invoked, false)
  })

  it('fails when DeepSeek returns no sources', async () => {
    await assert.rejects(
      () =>
        hostWebSearch(
          { query: '随造' },
          {
            principal: 'agent',
            settings: settings({ modelId: DEEPSEEK_PRO_MODEL }),
            fetchImpl: async () =>
              new Response(JSON.stringify({ output: [{ type: 'message', content: [] }] }), {
                status: 200,
              }),
          },
        ),
      /没有返回来源/,
    )
  })
})
