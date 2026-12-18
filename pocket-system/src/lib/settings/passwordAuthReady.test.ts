import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  emailAuthShowsPasswordField,
  passwordAuthBlockReason,
} from './passwordAuthReady.ts'

const messages = {
  needEmail: 'need-email',
  needPassword: 'need-password',
  passwordTooShort: 'too-short',
  needAge16: 'need-age',
  needEmailCode: 'need-code',
}

describe('passwordAuthBlockReason', () => {
  it('requires email and password before age when OTP is off', () => {
    assert.equal(
      passwordAuthBlockReason({
        email: '  ',
        password: '',
        mode: 'login',
        showAgeGate: true,
        age16: false,
        messages,
      }),
      'need-email',
    )
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: '',
        mode: 'login',
        showAgeGate: true,
        age16: false,
        messages,
      }),
      'need-password',
    )
  })

  it('requires email code before password when OTP is on', () => {
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: '',
        emailCode: '',
        mode: 'login',
        showAgeGate: false,
        age16: false,
        requiresEmailCode: true,
        messages,
      }),
      'need-code',
    )
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: '',
        emailCode: '123456',
        mode: 'login',
        showAgeGate: false,
        age16: false,
        requiresEmailCode: true,
        messages,
      }),
      null,
    )
  })

  it('still requires password on register with OTP', () => {
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: '',
        emailCode: '123456',
        mode: 'register',
        showAgeGate: false,
        age16: false,
        requiresEmailCode: true,
        messages,
      }),
      'need-password',
    )
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: 'short',
        emailCode: '123456',
        mode: 'register',
        showAgeGate: false,
        age16: false,
        requiresEmailCode: true,
        messages,
      }),
      'too-short',
    )
  })

  it('blocks short passwords only on register', () => {
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: 'short',
        mode: 'login',
        showAgeGate: false,
        age16: false,
        messages,
      }),
      null,
    )
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: 'short',
        mode: 'register',
        showAgeGate: false,
        age16: false,
        messages,
      }),
      'too-short',
    )
  })

  it('hides the password field on official OTP sign-in only', () => {
    assert.equal(
      emailAuthShowsPasswordField({
        requiresEmailCode: true,
        pane: 'signIn',
      }),
      false,
    )
    assert.equal(
      emailAuthShowsPasswordField({
        requiresEmailCode: true,
        pane: 'register',
      }),
      true,
    )
    assert.equal(
      emailAuthShowsPasswordField({
        requiresEmailCode: true,
        pane: 'forgot',
      }),
      false,
    )
    assert.equal(
      emailAuthShowsPasswordField({
        requiresEmailCode: false,
        pane: 'signIn',
      }),
      true,
    )
  })

  it('blocks missing age when the gate is shown, including login', () => {
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: 'password1',
        mode: 'login',
        showAgeGate: true,
        age16: false,
        messages,
      }),
      'need-age',
    )
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: 'password1',
        mode: 'register',
        showAgeGate: true,
        age16: true,
        messages,
      }),
      null,
    )
    assert.equal(
      passwordAuthBlockReason({
        email: 'a@b.co',
        password: 'password1',
        mode: 'login',
        showAgeGate: false,
        age16: false,
        messages,
      }),
      null,
    )
  })
})
