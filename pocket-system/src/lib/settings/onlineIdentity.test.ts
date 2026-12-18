import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  onlineIdentityCanSignIn,
  onlineIdentityShowLogin,
  onlineIdentityTitle,
} from './onlineIdentity.ts'

const labels = { signedIn: '已登录', signedOut: '未登录', local: '我' }

describe('onlineIdentityTitle', () => {
  it('prefers email, then signed-in, then signed-out when login exists', () => {
    assert.equal(onlineIdentityTitle('a@b.com', false, labels, true), 'a@b.com')
    assert.equal(onlineIdentityTitle('  a@b.com  ', true, labels, true), 'a@b.com')
    assert.equal(onlineIdentityTitle(undefined, true, labels, true), '已登录')
    assert.equal(onlineIdentityTitle('', false, labels, true), '未登录')
  })

  it('uses the local-build status when this build cannot sign in', () => {
    assert.equal(onlineIdentityTitle(undefined, false, labels, false), '我')
    assert.equal(onlineIdentityTitle('', false, labels, false), '我')
  })
})

describe('onlineIdentityCanSignIn', () => {
  it('is only true on a cloud build that is not offline', () => {
    assert.equal(
      onlineIdentityCanSignIn({ cloudBuild: true, profile: 'official' }),
      true,
    )
    assert.equal(
      onlineIdentityCanSignIn({ cloudBuild: true, profile: 'offline' }),
      false,
    )
    assert.equal(
      onlineIdentityCanSignIn({ cloudBuild: false, profile: 'official' }),
      false,
    )
  })
})

describe('onlineIdentityShowLogin', () => {
  it('only offers login on a cloud build that is not offline or signed in', () => {
    assert.equal(
      onlineIdentityShowLogin({
        cloudBuild: true,
        profile: 'official',
        signedIn: false,
      }),
      true,
    )
    assert.equal(
      onlineIdentityShowLogin({
        cloudBuild: true,
        profile: 'offline',
        signedIn: false,
      }),
      false,
    )
    assert.equal(
      onlineIdentityShowLogin({
        cloudBuild: true,
        profile: 'official',
        signedIn: true,
      }),
      false,
    )
    assert.equal(
      onlineIdentityShowLogin({
        cloudBuild: false,
        profile: 'official',
        signedIn: false,
      }),
      false,
    )
  })
})

describe('useOnlineIdentity', () => {
  it('subscribes so the settings title updates when a dead session is cleared', () => {
    const src = readFileSync(
      new URL('../../components/online-settings/OnlineIdentityCard.tsx', import.meta.url),
      'utf8',
    )
    assert.match(src, /subscribeCloudSession\(\(\) => setSessionTick/)
    assert.match(src, /settings\.root\.user\.localBuild/)
    assert.doesNotMatch(src, /chrome\.tab\.settings/)
  })
})
