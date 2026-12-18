import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import type { ApiSettings } from '../../types.ts'
import { CLOUD_WEB_SEARCH_ENGINE } from './contract.ts'
import {
  listWebSearchEngines,
  registerWebSearchEngine,
  type WebSearchEngine,
} from './engineRegistry.ts'
import { installChannelSlot } from '../capability/query.ts'
import { hostWebSearch } from './host.ts'
import { resolveWebSearchEngine } from './resolve.ts'
import { WEB_SEARCH_NOT_SHIPPED } from './shipped.ts'

const byokSettings = { aiTransport: 'byok', providers: [], effortBindings: {} } as unknown as ApiSettings

function fakeEngine(applies: boolean, calls: string[]): WebSearchEngine {
  return {
    id: 'fake-local',
    label: 'Fake',
    gatewayProvider: 'fake',
    applies: () => applies,
    async search(input) {
      calls.push(input.query)
      return {
        provider: 'fake',
        intent: 'search',
        query: input.query,
        results: [{ title: 'A', url: 'https://a.example', snippet: '' }],
      }
    },
  }
}

describe('web search engine registry', () => {
  beforeEach(() => installChannelSlot({ capabilities: { 'web.search': 'on' } }))
  afterEach(() => installChannelSlot(null))

  it('resolves to the cloud route when no local engine is registered', () => {
    assert.equal(listWebSearchEngines().length, 0)
    assert.equal(resolveWebSearchEngine(byokSettings), CLOUD_WEB_SEARCH_ENGINE)
    assert.equal(resolveWebSearchEngine(byokSettings, 'studio'), CLOUD_WEB_SEARCH_ENGINE)
  })

  it('returns the id of the first registered engine that applies', () => {
    registerWebSearchEngine(fakeEngine(true, []))
    assert.equal(resolveWebSearchEngine(byokSettings), 'fake-local')
  })

  it('falls back to the cloud route when no engine applies', () => {
    registerWebSearchEngine(fakeEngine(false, []))
    assert.equal(resolveWebSearchEngine(byokSettings), CLOUD_WEB_SEARCH_ENGINE)
  })

  it('searches through the registered engine and not the cloud route', async () => {
    const calls: string[] = []
    registerWebSearchEngine(fakeEngine(true, calls))
    let invoked = false
    const doc = await hostWebSearch(
      { query: '随造' },
      {
        principal: 'agent',
        settings: byokSettings,
        invoke: () => {
          invoked = true
          throw new Error('cloud should not run')
        },
      },
    )
    assert.equal(invoked, false)
    assert.deepEqual(calls, ['随造'])
    assert.equal(doc.provider, 'fake')
  })
})

describe('hostWebSearch shipping gate', () => {
  it('rejects when web.search is off', async () => {
    installChannelSlot({ capabilities: { 'web.search': 'off' } })
    await assert.rejects(
      () => hostWebSearch({ query: 'test' }, { principal: 'agent' }),
      (err: unknown) => err instanceof Error && err.message === WEB_SEARCH_NOT_SHIPPED,
    )
    installChannelSlot(null)
  })
})
