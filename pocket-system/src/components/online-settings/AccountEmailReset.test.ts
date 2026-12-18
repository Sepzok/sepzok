import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { validateEmailResetForm } from './AccountEmailReset.tsx'

const src = readFileSync(new URL('./AccountEmailReset.tsx', import.meta.url), 'utf8')
const account = [
  readFileSync(new URL('./OnlineAccountPage.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./AccountSignedInPanel.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./AccountAuthFooter.tsx', import.meta.url), 'utf8'),
].join('\n')

describe('email password reset UI', () => {
  it('validates email, code, length, and confirm match', () => {
    const messages = {
      needEmail: 'needEmail',
      needEmailCode: 'needCode',
      passwordTooShort: 'short',
      passwordMismatch: 'mismatch',
    }
    assert.equal(
      validateEmailResetForm({
        email: '',
        code: '1',
        password: '12345678',
        confirm: '12345678',
        messages,
      }),
      'needEmail',
    )
    assert.equal(
      validateEmailResetForm({
        email: 'a@b.c',
        code: '',
        password: '12345678',
        confirm: '12345678',
        messages,
      }),
      'needCode',
    )
    assert.equal(
      validateEmailResetForm({
        email: 'a@b.c',
        code: '123456',
        password: 'short',
        confirm: 'short',
        messages,
      }),
      'short',
    )
    assert.equal(
      validateEmailResetForm({
        email: 'a@b.c',
        code: '123456',
        password: '12345678',
        confirm: '87654321',
        messages,
      }),
      'mismatch',
    )
    assert.equal(
      validateEmailResetForm({
        email: 'a@b.c',
        code: '123456',
        password: '12345678',
        confirm: '12345678',
        messages,
      }),
      null,
    )
  })

  it('sends recovery mail and verifies type recovery', () => {
    assert.match(src, /cloudSendEmailResetCode/)
    assert.match(src, /cloudResetPasswordWithEmailOtp/)
    assert.doesNotMatch(src, /cloudSendEmailCode|signInWithOtp|type:\s*'email'/)
  })

  it('keeps forgot as a secondary pane that does not replace login chrome permanently', () => {
    assert.match(account, /passwordPane.*forgot/)
    assert.match(account, /setPasswordPane\('signIn'\)/)
    assert.match(account, /forgotPassword/)
    assert.match(account, /passwordPane === 'forgot' \? null/)
    assert.match(account, /passwordPane === 'signIn'/)
    assert.match(account, /setPasswordPane\('forgot'\)/)
  })
})
