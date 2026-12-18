import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  accessJwtStillLive,
  accessSessionStillLive,
  readTokenExpiry,
  sessionTokenSub,
  sessionTokensDifferentUser,
} from './tokenExpiry.ts'

function jwtWithExp(exp: number): string {
  const header = btoa('{"alg":"none"}').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  const payload = btoa(JSON.stringify({ exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
  return `${header}.${payload}.x`
}

describe('tokenExpiry', () => {
  it('treats a future numeric exp as live', () => {
    const now = 1_700_000_000
    const token = jwtWithExp(now + 60)
    assert.equal(accessJwtStillLive(token, now), true)
    assert.deepEqual(readTokenExpiry(token, now), { hasToken: true, tokenExpired: false })
  })

  it('treats a past numeric exp as expired, not live', () => {
    const now = 1_700_000_000
    const token = jwtWithExp(now - 1)
    assert.equal(accessJwtStillLive(token, now), false)
    assert.deepEqual(readTokenExpiry(token, now), { hasToken: true, tokenExpired: true })
  })

  it('does not treat a token without exp as live', () => {
    const header = btoa('{"alg":"none"}')
    const payload = btoa('{}')
    const token = `${header}.${payload}.x`
    assert.equal(accessJwtStillLive(token), false)
    assert.deepEqual(readTokenExpiry(token), { hasToken: true, tokenExpired: false })
  })

  it('test max-age uses local issued-at, not JWT iat', () => {
    const now = 1_700_000_000
    const token = jwtWithExp(now + 3600)
    assert.equal(
      accessSessionStillLive(token, now, { issuedAtMs: now * 1000, testMaxAgeSec: 120 }),
      true,
    )
    assert.equal(
      accessSessionStillLive(token, now + 121, {
        issuedAtMs: now * 1000,
        testMaxAgeSec: 120,
      }),
      false,
    )
    assert.equal(
      accessSessionStillLive(token, now + 121, { testMaxAgeSec: 120 }),
      false,
    )
    assert.equal(
      accessSessionStillLive(token, now + 121, {
        issuedAtMs: now * 1000,
        testMaxAgeSec: 0,
      }),
      true,
    )
  })

  it('names a user only when both JWTs have a sub and they differ', () => {
    const header = btoa('{"alg":"none"}').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
    const withSub = (sub: string) => {
      const payload = btoa(JSON.stringify({ sub, exp: 2000 }))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '')
      return `${header}.${payload}.x`
    }
    assert.equal(sessionTokenSub(withSub('tester')), 'tester')
    assert.equal(sessionTokensDifferentUser(withSub('tester'), withSub('phone')), true)
    assert.equal(sessionTokensDifferentUser(withSub('tester'), withSub('tester')), false)
    assert.equal(sessionTokensDifferentUser(withSub('tester'), jwtWithExp(2000)), false)
  })
})
