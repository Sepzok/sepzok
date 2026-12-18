import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DISPLAY_LAN_PREVIEW_EIGHT_HOST,
  DISPLAY_LAN_PREVIEW_SIX_HOST,
} from '../web/displayCast/lan.ts'
import { createDevLanHost } from '../web/displayCast/devLanHost.ts'
import {
  displayLanHref,
  encodeDisplayLanCodeFromUrl,
  expectedDisplayLanCodeLength,
} from '../web/displayCast/lanCode.ts'

function decodeBody(body: Uint8Array): string {
  return new TextDecoder().decode(body)
}

function req(
  method: string,
  path: string,
  extra: { headers?: Record<string, string>; body?: string } = {},
) {
  return {
    method,
    path,
    query: {},
    headers: extra.headers || {},
    body: extra.body || '',
  }
}

describe('DEV display LAN host', () => {
  it('encodes the detected NIC address, not a fixture', () => {
    const six = createDevLanHost({
      detectIp: () => DISPLAY_LAN_PREVIEW_SIX_HOST,
    }).start()
    assert.equal(six.lanUrl, displayLanHref(DISPLAY_LAN_PREVIEW_SIX_HOST))
    assert.equal(encodeDisplayLanCodeFromUrl(six.lanUrl), '000264')
    assert.equal(expectedDisplayLanCodeLength('000264'), 6)

    const eight = createDevLanHost({
      detectIp: () => DISPLAY_LAN_PREVIEW_EIGHT_HOST,
    }).start()
    const code = encodeDisplayLanCodeFromUrl(eight.lanUrl)
    assert.equal(eight.lanUrl, displayLanHref(DISPLAY_LAN_PREVIEW_EIGHT_HOST))
    assert.notEqual(eight.lanUrl, displayLanHref(DISPLAY_LAN_PREVIEW_SIX_HOST))
    assert.equal(code?.[0], '8')
    assert.equal(expectedDisplayLanCodeLength(code || ''), 8)
  })

  it('refuses to start without a private IPv4', () => {
    const host = createDevLanHost({ detectIp: () => null })
    assert.equal(host.available(), false)
    assert.throws(() => host.start(), /Wi-Fi|不可用/)
  })

  it('opens a room only after the desk code and keeps the owner token off the socket', () => {
    const host = createDevLanHost({
      detectIp: () => DISPLAY_LAN_PREVIEW_SIX_HOST,
    })
    host.start({
      landingHtml: '<!doctype html><title>landing</title>',
      guestHtml: '<!doctype html><p>__CODE__</p><p>__CLAIM_URL__</p>',
    })
    const landing = host.dispatch(req('GET', '/display'))
    assert.equal(landing.status, 200)
    assert.match(decodeBody(landing.body), /landing/)

    assert.equal(host.status().roomCode, null)
    const deskCode = host.status().deskCode || ''
    assert.match(deskCode, /^\d{8}$/)

    const refused = host.dispatch(req('POST', '/v1/display/rooms'))
    assert.equal(refused.status, 403)
    assert.equal(decodeBody(refused.body).includes('ownerToken'), false)
    assert.equal(decodeBody(refused.body).includes('claimNonce'), false)

    const wrong = deskCode === '00000000' ? '11111111' : '00000000'
    const denied = host.dispatch(
      req('POST', '/v1/display/desk', { body: JSON.stringify({ deskCode: wrong }) }),
    )
    assert.equal(denied.status, 403)
    assert.equal(host.status().roomCode, null)

    const opened = host.dispatch(
      req('POST', '/v1/display/desk', { body: JSON.stringify({ deskCode }) }),
    )
    assert.equal(opened.status, 200)
    const room = JSON.parse(decodeBody(opened.body)) as {
      code?: string
      ownerToken?: string
      claimNonce?: string
    }
    assert.match(room.code || '', /^[a-z0-9]{8}$/)
    assert.equal(room.ownerToken, undefined)
    assert.equal(room.claimNonce, undefined)
    const setCookie = opened.headers?.['Set-Cookie'] || ''
    assert.match(setCookie, /sepzok_display_desk=/)
    assert.match(setCookie, /HttpOnly/)
    assert.doesNotMatch(setCookie, /Secure/)
    const session = /sepzok_display_desk=([^;]+)/.exec(setCookie)?.[1] || ''
    assert.ok(session)
    assert.equal(host.status().roomCode, room.code)
    assert.equal(host.status().deskCode, null)

    const guest = host.dispatch(req('GET', `/v1/display/r/${room.code}`))
    assert.equal(guest.status, 200)
    assert.match(decodeBody(guest.body), new RegExp(room.code || ''))

    const createdRes = host.dispatch(req('POST', `/v1/display/r/${room.code}/request`))
    assert.equal(createdRes.status, 200)
    const created = JSON.parse(decodeBody(createdRes.body)) as {
      requestId: string
      matchCode: string
      claimToken?: string
    }
    assert.equal(created.matchCode.length, 4)
    assert.ok(created.requestId)
    assert.equal(created.claimToken, undefined)

    const anon = host.dispatch(req('GET', `/v1/display/r/${room.code}/state`))
    const anonState = JSON.parse(decodeBody(anon.body)) as {
      claimNonce?: string
      pending: Array<{ requestId?: string }>
    }
    assert.equal(anonState.claimNonce, undefined)
    assert.equal(anonState.pending[0]?.requestId, undefined)
    const qrDenied = host.dispatch(req('GET', `/v1/display/r/${room.code}/qr.svg`))
    assert.equal(qrDenied.status, 403)

    const cookie = { cookie: `sepzok_display_desk=${session}` }
    const st = host.dispatch(
      req('GET', `/v1/display/r/${room.code}/state`, { headers: cookie }),
    )
    const state = JSON.parse(decodeBody(st.body)) as {
      status: string
      claimNonce?: string
      pending: Array<{ matchCode: string; requestId?: string }>
    }
    assert.equal(state.status, 'pending')
    assert.equal(state.pending[0]?.matchCode, created.matchCode)
    assert.equal(state.pending[0]?.requestId, created.requestId)
    assert.ok(state.claimNonce)
    const qr = host.dispatch(req('GET', `/v1/display/r/${room.code}/qr.svg`, { headers: cookie }))
    assert.equal(qr.status, 200)
    assert.match(decodeBody(qr.body), new RegExp(state.claimNonce || ''))
    assert.equal(host.status().lanUrl, displayLanHref(DISPLAY_LAN_PREVIEW_SIX_HOST))
  })

  it('locks the desk code after five failures', () => {
    const host = createDevLanHost({
      detectIp: () => DISPLAY_LAN_PREVIEW_SIX_HOST,
    })
    host.start()
    const deskCode = host.status().deskCode || ''
    const wrong = deskCode === '00000000' ? '11111111' : '00000000'
    for (let i = 0; i < 5; i++) {
      const denied = host.dispatch(
        req('POST', '/v1/display/desk', { body: JSON.stringify({ deskCode: wrong }) }),
      )
      assert.equal(denied.status, 403)
    }
    const locked = host.dispatch(
      req('POST', '/v1/display/desk', { body: JSON.stringify({ deskCode }) }),
    )
    assert.equal(locked.status, 403)
    assert.match(decodeBody(locked.body), /失效/)
    assert.equal(host.status().roomCode, null)
    assert.equal(host.status().deskCode, null)
  })
})
