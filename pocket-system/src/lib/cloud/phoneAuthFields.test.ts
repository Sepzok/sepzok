import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  inviteCodeInputAcceptable,
  normalizeInviteCodeInput,
  phoneAuthCanSubmit,
  phoneAuthVisibleFields,
} from './phoneAuthFields.ts'

describe('phone auth field flags', () => {
  it('phase 1 shows invite only', () => {
    assert.deepEqual(
      phoneAuthVisibleFields({ requiresInvite: true, requiresSms: false }),
      { showInvite: true, showSms: false, showSendSms: false },
    )
    assert.equal(
      phoneAuthCanSubmit({
        phone: '13800138000',
        inviteCode: '123456',
        requiresInvite: true,
        requiresSms: false,
      }),
      true,
    )
    assert.equal(
      phoneAuthCanSubmit({
        phone: '13800138000',
        requiresInvite: true,
        requiresSms: false,
      }),
      false,
    )
    assert.equal(
      phoneAuthCanSubmit({
        phone: '13800138000',
        inviteCode: '12345',
        requiresInvite: true,
        requiresSms: false,
      }),
      false,
    )
    assert.equal(
      phoneAuthCanSubmit({
        phone: '13800138000',
        inviteCode: 'AB3DEFGHJK',
        requiresInvite: true,
        requiresSms: false,
      }),
      true,
    )
    assert.equal(
      phoneAuthCanSubmit({
        phone: '13800138000',
        inviteCode: '87654321',
        requiresInvite: true,
        requiresSms: false,
      }),
      true,
    )
    assert.equal(normalizeInviteCodeInput('ab3d-efghjk'), 'AB3DEFGHJK')
    assert.equal(inviteCodeInputAcceptable('12345'), false)
    assert.equal(inviteCodeInputAcceptable('ABCD12'), false)
  })

  it('phase 2 needs invite and sms', () => {
    assert.deepEqual(
      phoneAuthVisibleFields({ requiresInvite: true, requiresSms: true }),
      { showInvite: true, showSms: true, showSendSms: true },
    )
    assert.equal(
      phoneAuthCanSubmit({
        phone: '13800138000',
        inviteCode: '123456',
        requiresInvite: true,
        requiresSms: true,
      }),
      false,
    )
    assert.equal(
      phoneAuthCanSubmit({
        phone: '13800138000',
        inviteCode: '123456',
        smsCode: '123456',
        requiresInvite: true,
        requiresSms: true,
      }),
      true,
    )
  })

  it('phase 3 shows sms only', () => {
    assert.deepEqual(
      phoneAuthVisibleFields({ requiresInvite: false, requiresSms: true }),
      { showInvite: false, showSms: true, showSendSms: true },
    )
    assert.equal(
      phoneAuthCanSubmit({
        phone: '13800138000',
        smsCode: '123456',
        requiresInvite: false,
        requiresSms: true,
      }),
      true,
    )
  })
})
