import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  MINE_CONNECT_PREFIX,
  MINE_CONNECT_QUERY,
  consumeMineConnectQuery,
  encodeMineConnectPayload,
  parseMineConnectPayload,
} from './mineConnect.ts'

describe('mineConnect', () => {
  it('encodes and parses prefix payload', () => {
    const text = encodeMineConnectPayload({
      apiBase: 'https://mine.example.com/',
      label: '家里',
    })
    assert.ok(text.startsWith(MINE_CONNECT_PREFIX))
    const got = parseMineConnectPayload(text)
    assert.equal(got.ok, true)
    if (!got.ok) return
    assert.equal(got.draft.apiBase, 'https://mine.example.com')
    assert.equal(got.draft.label, '家里')
  })

  it('parses pure JSON with sepzokMine', () => {
    const got = parseMineConnectPayload(
      JSON.stringify({
        sepzokMine: 'v1',
        apiBase: 'http://127.0.0.1:8787',
      }),
    )
    assert.equal(got.ok, true)
    if (!got.ok) return
    assert.equal(got.draft.apiBase, 'http://127.0.0.1:8787')
  })

  it('rejects missing apiBase and non-http', () => {
    assert.equal(
      parseMineConnectPayload(
        MINE_CONNECT_PREFIX + JSON.stringify({ sepzokMine: 'v1' }),
      ).ok,
      false,
    )
    assert.equal(
      parseMineConnectPayload(
        MINE_CONNECT_PREFIX +
          JSON.stringify({ sepzokMine: 'v1', apiBase: 'ftp://x' }),
      ).ok,
      false,
    )
  })

  it('rejects transfer prefix', () => {
    assert.equal(
      parseMineConnectPayload('sepzok-transfer:v1:abc').ok,
      false,
    )
  })

  it('parses host deep-link URL with pocket-mine query', () => {
    const payload = encodeMineConnectPayload({
      apiBase: 'https://mine.example.com',
      label: '家里',
    })
    const href = `http://127.0.0.1:5173/?${MINE_CONNECT_QUERY}=${encodeURIComponent(payload)}`
    const got = parseMineConnectPayload(href)
    assert.equal(got.ok, true)
    if (!got.ok) return
    assert.equal(got.draft.apiBase, 'https://mine.example.com')
    assert.equal(got.draft.label, '家里')
  })

  it('consumeMineConnectQuery strips query and returns draft', () => {
    const payload = encodeMineConnectPayload({
      apiBase: 'http://127.0.0.1:8787',
    })
    const replaced: string[] = []
    const draft = consumeMineConnectQuery(
      `?locale=zh-CN&${MINE_CONNECT_QUERY}=${encodeURIComponent(payload)}`,
      (href) => {
        replaced.push(href)
      },
    )
    assert.ok(draft)
    assert.equal(draft?.apiBase, 'http://127.0.0.1:8787')
    assert.equal(replaced.length, 1)
    assert.ok(!replaced[0].includes(MINE_CONNECT_QUERY))
    assert.ok(replaced[0].includes('locale=zh-CN'))
  })

  it('consumeMineConnectQuery returns null when query missing', () => {
    assert.equal(consumeMineConnectQuery('?locale=en', () => {}), null)
  })
})
