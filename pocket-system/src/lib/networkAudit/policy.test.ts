import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  classifyNetworkUrl,
  sanitizeNetworkUrl,
  shouldAuditUrl,
} from './policy.ts'

describe('networkAudit policy', () => {
  it('treats same-origin and app assets as local', () => {
    assert.equal(
      classifyNetworkUrl('https://app.example/foo', 'https://app.example'),
      'local',
    )
    assert.equal(
      classifyNetworkUrl(
        'https://appassets.androidplatform.net/index.html',
        'https://appassets.androidplatform.net',
      ),
      'local',
    )
    assert.equal(classifyNetworkUrl('data:text/plain,hi'), 'local')
    assert.equal(classifyNetworkUrl('blob:https://app.example/1'), 'local')
    assert.equal(classifyNetworkUrl('sepzok://store/x'), 'local')
  })

  it('treats other http(s) hosts as remote', () => {
    assert.equal(
      classifyNetworkUrl('https://api.example/v1', 'https://app.example'),
      'remote',
    )
    assert.equal(
      classifyNetworkUrl('http://127.0.0.1:7924/ingest', 'https://app.example'),
      'remote',
    )
    assert.equal(shouldAuditUrl('https://cdn.example/x.js', 'https://app.example'), true)
    assert.equal(shouldAuditUrl('/vite.svg', 'https://app.example'), false)
  })

  it('redacts sensitive query keys', () => {
    const out = sanitizeNetworkUrl(
      'https://api.example/v1?q=ok&access_token=secret&api_key=k',
      'https://app.example',
    )
    assert.match(out, /q=ok/)
    assert.match(out, /access_token=\*/)
    assert.match(out, /api_key=\*/)
    assert.doesNotMatch(out, /secret/)
  })
})
