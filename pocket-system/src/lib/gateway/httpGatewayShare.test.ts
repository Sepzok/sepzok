import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  extractHttpGatewayShare,
  HTTP_GATEWAY_SHARE_PREFIX,
  parseHttpGatewayShare,
  serializeHttpGatewayShare,
  stripHttpGatewayShare,
} from './httpGatewayShare.ts'

describe('httpGatewayShare', () => {
  it('parses prefix JSON', () => {
    const raw =
      HTTP_GATEWAY_SHARE_PREFIX +
      JSON.stringify({
        sepzokHttpGateway: 'v1',
        id: 'vendor-cal',
        label: '日历',
        baseUrl: 'https://api.example.com/',
        auth: { type: 'bearer', token: 'tok123' },
      })
    const got = parseHttpGatewayShare(raw)
    assert.equal(got.ok, true)
    if (!got.ok) return
    assert.equal(got.draft.id, 'vendor-cal')
    assert.equal(got.draft.baseUrl, 'https://api.example.com')
    assert.equal(got.draft.auth?.type, 'bearer')
  })

  it('parses bare JSON with marker', () => {
    const raw = JSON.stringify({
      sepzokHttpGateway: 'v1',
      baseUrl: 'https://api.example.com',
      auth: {
        type: 'headers',
        headers: { Authorization: 'Bearer x' },
      },
    })
    const got = parseHttpGatewayShare(raw)
    assert.equal(got.ok, true)
    if (!got.ok) return
    assert.equal(got.draft.auth?.type, 'headers')
  })

  it('rejects MCP JSON', () => {
    const got = parseHttpGatewayShare(
      JSON.stringify({
        sepzokHttpGateway: 'v1',
        baseUrl: 'https://api.example.com',
        mcpServers: { a: { url: 'https://mcp.example.com' } },
      }),
    )
    assert.equal(got.ok, false)
    if (got.ok) return
    assert.equal(got.error, 'http_gateway_share_not_mcp')
  })

  it('rejects legacy ERP auth fields', () => {
    const got = parseHttpGatewayShare(
      JSON.stringify({
        sepzokHttpGateway: 'v1',
        baseUrl: 'https://api.example.com',
        db: 'prod',
        uid: 2,
      }),
    )
    assert.equal(got.ok, false)
    if (got.ok) return
    assert.equal(got.error, 'http_gateway_share_invalid_fields')
  })

  it('rejects non-http URL', () => {
    const got = parseHttpGatewayShare(
      JSON.stringify({
        sepzokHttpGateway: 'v1',
        baseUrl: 'ftp://x',
      }),
    )
    assert.equal(got.ok, false)
  })

  it('rejects unmarked JSON', () => {
    const got = parseHttpGatewayShare(
      JSON.stringify({ baseUrl: 'https://api.example.com' }),
    )
    assert.equal(got.ok, false)
    if (got.ok) return
    assert.equal(got.error, 'http_gateway_share_not_marked')
  })

  it('extracts from surrounding prose and strips', () => {
    const payload =
      HTTP_GATEWAY_SHARE_PREFIX +
      JSON.stringify({
        sepzokHttpGateway: 'v1',
        baseUrl: 'https://api.example.com',
      })
    const text = `请接上这个网关\n${payload}\n谢谢`
    const extracted = extractHttpGatewayShare(text)
    assert.ok(extracted?.ok)
    if (!extracted?.ok) return
    const rest = stripHttpGatewayShare(text, extracted.matchedText)
    assert.match(rest, /请接上这个网关/)
    assert.doesNotMatch(rest, /sepzok-http-gateway/)
    assert.match(rest, /谢谢/)
  })

  it('does not treat plain URL prose as share', () => {
    assert.equal(
      extractHttpGatewayShare('接 https://api.example.com 的日历'),
      null,
    )
  })

  it('rejects cross-origin agentIndexUrl without pin', () => {
    const got = parseHttpGatewayShare(
      JSON.stringify({
        sepzokHttpGateway: 'v1',
        baseUrl: 'https://api.example.com',
        agentIndexUrl: 'https://docs.other.com/.well-known/agent-capabilities.json',
      }),
    )
    assert.equal(got.ok, false)
  })

  it('accepts same-origin routes and round-trips serialize', () => {
    const draft = {
      id: 'notes',
      label: '笔记',
      baseUrl: 'https://api.example.com',
      routes: [
        {
          name: 'list_notes',
          method: 'GET',
          path: '/notes',
          readOnly: true,
        },
      ],
    }
    const prefix = serializeHttpGatewayShare(draft, 'prefix')
    assert.ok(prefix.startsWith(HTTP_GATEWAY_SHARE_PREFIX))
    const again = parseHttpGatewayShare(prefix)
    assert.equal(again.ok, true)
    if (!again.ok) return
    assert.equal(again.draft.routes?.[0]?.name, 'list_notes')
  })
})
