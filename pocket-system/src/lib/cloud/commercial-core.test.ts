import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CloudApiError,
  formatUnknownError,
  isSmsSendRateLimited,
} from './commercial-core.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'

describe('formatUnknownError', () => {
  it('maps CloudBase English credential errors', () => {
    setLocaleForTests('zh-CN')
    assert.equal(
      formatUnknownError(new Error('Username or password incorrect.')),
      '用户名或密码不正确',
    )
    setLocaleForTests('en')
    assert.equal(
      formatUnknownError(new Error('Username or password incorrect.')),
      'Incorrect username or password',
    )
    setLocaleForTests('zh-CN')
  })

  it('maps CloudBase document quota errors', () => {
    setLocaleForTests('zh-CN')
    assert.match(
      formatUnknownError(
        new Error(
          '[LimitExceeded.OutOfReadRequestQuota] Read overrun. Please improve read specifications',
        ),
      ),
      /暂时不可用/,
    )
    setLocaleForTests('en')
    assert.match(
      formatUnknownError(new Error('EXCEED_REQUEST_LIMIT')),
      /Temporarily unavailable/i,
    )
    setLocaleForTests('zh-CN')
  })

  it('maps CloudBase per-minute SMS copy and sms_rate_limited', () => {
    setLocaleForTests('zh-CN')
    assert.equal(
      formatUnknownError(
        new Error('Your phone can receive up to 1 text message per minute.'),
      ),
      '验证码发送过于频繁，请 1 分钟后重试',
    )
    assert.equal(
      formatUnknownError(
        new CloudApiError(
          'Your phone can receive up to 1 text message per minute.',
          401,
          'sms_rate_limited',
        ),
      ),
      '验证码发送过于频繁，请 1 分钟后重试',
    )
    assert.equal(isSmsSendRateLimited(new CloudApiError('x', 429, 'sms_rate_limited')), true)
    setLocaleForTests('en')
    assert.match(
      formatUnknownError(
        new Error('Your phone can receive up to 1 text message per minute.'),
      ),
      /once a minute/i,
    )
    setLocaleForTests('zh-CN')
  })

  it('maps leftover English backup session-token errors', () => {
    setLocaleForTests('zh-CN')
    assert.equal(
      formatUnknownError(new Error('user backup must not include cloud session tokens')),
      '备份包含登录凭证，无法上传。',
    )
    setLocaleForTests('en')
    assert.equal(
      formatUnknownError(new Error('user backup must not include cloud session tokens')),
      'This backup includes sign-in credentials, so it cannot be uploaded.',
    )
    setLocaleForTests('zh-CN')
  })

  it('maps registration_capacity_unavailable without seats-full copy', () => {
    setLocaleForTests('zh-CN')
    const zh = formatUnknownError(
      new CloudApiError('x', 503, 'registration_capacity_unavailable'),
    )
    assert.equal(zh, '注册名额查询失败，请稍后重试。')
    assert.doesNotMatch(zh, /名额已满/)
    setLocaleForTests('en')
    const en = formatUnknownError(
      new CloudApiError('x', 503, 'registration_capacity_unavailable'),
    )
    assert.match(en, /Could not check sign-up capacity/i)
    assert.doesNotMatch(en, /full/i)
    setLocaleForTests('zh-CN')
  })
})
