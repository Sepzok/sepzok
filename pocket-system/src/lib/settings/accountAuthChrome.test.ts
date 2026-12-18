import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveAccountAuthChrome } from './accountAuthChrome.ts'

describe('resolveAccountAuthChrome', () => {
  it('email factor: password only, no phone switch; register follows publicRegister', () => {
    const open = resolveAccountAuthChrome({
      loginFactor: 'email',
      publicRegister: true,
      requiresInvite: true,
      inviteRedeem: true,
      requiresSms: true,
    })
    assert.equal(open.defaultMethod, 'password')
    assert.equal(open.allowPhone, false)
    assert.equal(open.allowMethodSwitch, false)
    assert.equal(open.canRegister, true)
    assert.equal(open.showAgeGate, true)
    assert.equal(open.requiresInvite, false)
    assert.equal(open.requiresSms, false)

    const closed = resolveAccountAuthChrome({
      loginFactor: 'email',
      publicRegister: false,
    })
    assert.equal(closed.canRegister, false)
    assert.equal(closed.showAgeGate, false)
    assert.equal(closed.allowPhone, false)
  })

  it('invite_sms: phone only, no password switch', () => {
    const chrome = resolveAccountAuthChrome({
      loginFactor: 'invite_sms',
      publicRegister: true,
      requiresInvite: true,
      requiresSms: true,
    })
    assert.equal(chrome.defaultMethod, 'phone')
    assert.equal(chrome.allowPhone, true)
    assert.equal(chrome.allowPassword, false)
    assert.equal(chrome.allowMethodSwitch, false)
    assert.equal(chrome.canRegister, false)
    assert.equal(chrome.showAgeGate, false)
    assert.equal(chrome.requiresInvite, true)
    assert.equal(chrome.requiresSms, true)
  })

  it('unresolved factor shows neither form', () => {
    const chrome = resolveAccountAuthChrome({
      loginFactor: null,
      publicRegister: true,
    })
    assert.equal(chrome.allowPhone, false)
    assert.equal(chrome.allowPassword, false)
    assert.equal(chrome.allowMethodSwitch, false)
    assert.equal(chrome.canRegister, false)
  })

  it('email register hidden when registration seats are full', () => {
    const chrome = resolveAccountAuthChrome({
      loginFactor: 'email',
      publicRegister: true,
      registrationOpen: false,
    })
    assert.equal(chrome.canRegister, false)
    assert.equal(chrome.showAgeGate, false)
  })

  it('sms factor: phone only, no invite and no register button', () => {
    const chrome = resolveAccountAuthChrome({
      loginFactor: 'sms',
      publicRegister: false,
      requiresInvite: false,
      requiresSms: true,
    })
    assert.equal(chrome.defaultMethod, 'phone')
    assert.equal(chrome.allowPhone, true)
    assert.equal(chrome.allowPassword, false)
    assert.equal(chrome.allowMethodSwitch, false)
    assert.equal(chrome.requiresInvite, false)
    assert.equal(chrome.requiresSms, true)
    assert.equal(chrome.canRegister, false)
  })

  it('email shows Google only when the public client id is set', () => {
    const hidden = resolveAccountAuthChrome({
      loginFactor: 'email',
      oauthProviders: ['google', 'apple'],
    })
    assert.equal(hidden.allowGoogle, false)
    assert.equal(hidden.allowApple, false)

    const google = resolveAccountAuthChrome({
      loginFactor: 'email',
      oauthProviders: ['google'],
      googleClientId: '123456789-abc.apps.googleusercontent.com',
      nativeApple: true,
    })
    assert.equal(google.allowGoogle, true)
    assert.equal(google.allowApple, false)
  })

  it('Apple appears only on a native shell that public-config enabled', () => {
    const web = resolveAccountAuthChrome({
      loginFactor: 'email',
      oauthProviders: ['apple', 'google'],
      googleClientId: '123456789-abc.apps.googleusercontent.com',
    })
    assert.equal(web.allowApple, false)
    const native = resolveAccountAuthChrome({
      loginFactor: 'email',
      oauthProviders: ['apple'],
      nativeApple: true,
    })
    assert.equal(native.allowApple, true)
    assert.equal(native.allowGoogle, false)
  })

  it('phone factors never show Google or Apple', () => {
    for (const loginFactor of ['sms', 'invite', 'invite_sms'] as const) {
      const chrome = resolveAccountAuthChrome({
        loginFactor,
        oauthProviders: ['google', 'apple'],
        googleClientId: '123456789-abc.apps.googleusercontent.com',
        nativeApple: true,
      })
      assert.equal(chrome.allowGoogle, false)
      assert.equal(chrome.allowApple, false)
    }
    const unresolved = resolveAccountAuthChrome({
      loginFactor: null,
      oauthProviders: ['google'],
      googleClientId: '123456789-abc.apps.googleusercontent.com',
      nativeApple: true,
    })
    assert.equal(unresolved.allowGoogle, false)
    assert.equal(unresolved.allowApple, false)
  })

  it('public-config client accepts loginFactor email', () => {
    const src = readFileSync(
      fileURLToPath(
        new URL('../cloud/providers/api-client.ts', import.meta.url),
      ),
      'utf8',
    )
    assert.match(src, /loginFactor === 'email'/)
    assert.match(src, /'invite' \| 'invite_sms' \| 'sms' \| 'email'/)
  })
})
