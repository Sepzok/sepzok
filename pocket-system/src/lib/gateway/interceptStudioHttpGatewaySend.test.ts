import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { HTTP_GATEWAY_SHARE_PREFIX } from './httpGatewayShare.ts'
import { interceptStudioHttpGatewaySend } from './interceptStudioHttpGatewaySend.ts'

describe('interceptStudioHttpGatewaySend', () => {
  it('strips gateway text and keeps remainder', async () => {
    const payload =
      HTTP_GATEWAY_SHARE_PREFIX +
      JSON.stringify({
        sepzokHttpGateway: 'v1',
        baseUrl: 'https://api.example.com',
      })
    const got = await interceptStudioHttpGatewaySend({
      text: `接上\n${payload}\n继续做`,
      images: [],
    })
    assert.ok(got.draft)
    assert.equal(got.draft?.baseUrl, 'https://api.example.com')
    assert.match(got.text, /接上/)
    assert.match(got.text, /继续做/)
    assert.doesNotMatch(got.text, /sepzok-http-gateway/)
  })

  it('leaves plain URL prose alone', async () => {
    const got = await interceptStudioHttpGatewaySend({
      text: '接 https://api.example.com 的日历',
    })
    assert.equal(got.draft, null)
    assert.equal(got.text, '接 https://api.example.com 的日历')
  })
})
