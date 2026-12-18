import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  hubListenIsLanReachable,
  hubLoopbackUrl,
  LOCAL_HUB_LISTEN_DEFAULT,
  resolveHubListenHost,
} from './local-hub-bind.mjs'

describe('local-hub-bind', () => {
  it('defaults to all-interfaces bind', () => {
    assert.equal(LOCAL_HUB_LISTEN_DEFAULT, '0.0.0.0')
    assert.equal(resolveHubListenHost(undefined), '0.0.0.0')
    assert.equal(resolveHubListenHost(''), '0.0.0.0')
    assert.equal(resolveHubListenHost('lan'), '0.0.0.0')
  })

  it('allows loopback opt-out', () => {
    assert.equal(resolveHubListenHost('127.0.0.1'), '127.0.0.1')
    assert.equal(resolveHubListenHost('loopback'), '127.0.0.1')
    assert.equal(hubListenIsLanReachable('127.0.0.1'), false)
    assert.equal(hubListenIsLanReachable('0.0.0.0'), true)
  })

  it('builds operator loopback url', () => {
    assert.equal(hubLoopbackUrl(39188, '/android'), 'http://127.0.0.1:39188/android')
  })
})
