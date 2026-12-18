import assert from 'node:assert/strict'
import { describe, it, afterEach } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import {
  POCKET_WEB_ROUTES,
  resolveWebSearchSyncPrereq,
  syncHostWebSearchToGatewayIfReady,
} from './syncWebSearch.ts'

describe('syncWebSearch routes', () => {
  it('exposes web_search and news_headlines under /v1', () => {
    assert.deepEqual(
      POCKET_WEB_ROUTES.map((r) => r.name),
      ['web_search', 'news_headlines'],
    )
    assert.equal(POCKET_WEB_ROUTES[0].path, '/web-search')
    assert.equal(POCKET_WEB_ROUTES[1].path, '/web-search/news')
    assert.ok(POCKET_WEB_ROUTES.every((r) => r.readOnly && !r.confirmRequired))
    assert.ok(POCKET_WEB_ROUTES.every((r) => r.invokeStyle === 'json_body'))
  })
})

describe('resolveWebSearchSyncPrereq', () => {
  const ready = {
    paired: true,
    cloudEnabled: true,
    apiBase: 'https://api.example.com',
    session: 'tok',
  }

  it('ready when paired + cloud + session + apiBase', () => {
    assert.deepEqual(resolveWebSearchSyncPrereq(ready), { ready: true })
  })

  it('skips not_paired without treating as error', () => {
    assert.deepEqual(resolveWebSearchSyncPrereq({ ...ready, paired: false }), {
      ready: false,
      reason: 'not_paired',
    })
  })

  it('skips cloud_disabled', () => {
    assert.deepEqual(
      resolveWebSearchSyncPrereq({ ...ready, cloudEnabled: false }),
      { ready: false, reason: 'cloud_disabled' },
    )
  })

  it('skips not_logged_in', () => {
    assert.deepEqual(resolveWebSearchSyncPrereq({ ...ready, session: null }), {
      ready: false,
      reason: 'not_logged_in',
    })
  })

  it('skips missing_api_base', () => {
    assert.deepEqual(resolveWebSearchSyncPrereq({ ...ready, apiBase: '' }), {
      ready: false,
      reason: 'missing_api_base',
    })
  })
})

describe('syncHostWebSearchToGatewayIfReady shipping gate', () => {
  afterEach(() => installChannelSlot(null))

  it('skips not_shipped when web.search is off', async () => {
    installChannelSlot({ capabilities: { 'web.search': 'off' } })
    const outcome = await syncHostWebSearchToGatewayIfReady()
    assert.equal(outcome.status, 'skipped')
    if (outcome.status === 'skipped') {
      assert.equal(outcome.reason, 'not_shipped')
    }
  })
})
