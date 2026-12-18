import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isTechnicalDeviceLabel,
  pickFriendlyDeviceName,
} from '../web/friendlyDeviceName.ts'

describe('isTechnicalDeviceLabel', () => {
  it('flags origins, anon ids, and long hex', () => {
    assert.equal(isTechnicalDeviceLabel('http://192.168.1.8:48776'), true)
    assert.equal(
      isTechnicalDeviceLabel('anon_abcdef0123456789abcdef0123456789'),
      true,
    )
    assert.equal(
      isTechnicalDeviceLabel('a1b2c3d4e5f60718293a4b5c6d7e8f90'),
      true,
    )
    assert.equal(isTechnicalDeviceLabel('192.168.1.8:48776'), true)
    assert.equal(isTechnicalDeviceLabel('书房的电脑'), false)
    assert.equal(isTechnicalDeviceLabel('Redmi Note 8'), false)
  })
})

describe('pickFriendlyDeviceName', () => {
  it('skips technical candidates and short codes when asked', () => {
    assert.equal(
      pickFriendlyDeviceName({
        candidates: [
          'anon_abc',
          'http://10.0.0.2:1',
          'TFZ2',
          'a1b2c3d4e5f60718293a4b5c6d7e8f90',
          '书房电脑',
        ],
        rejectIds: ['a1b2c3d4e5f60718293a4b5c6d7e8f90'],
        skipShortCode: true,
      }),
      '书房电脑',
    )
    assert.equal(
      pickFriendlyDeviceName({
        candidates: ['anon_x', 'TFZ2'],
        skipShortCode: true,
      }),
      '',
    )
    assert.equal(
      pickFriendlyDeviceName({
        candidates: ['anon_x', 'TFZ2'],
        skipShortCode: false,
      }),
      'TFZ2',
    )
  })

  it('never returns rejected ids even if they look plain', () => {
    assert.equal(
      pickFriendlyDeviceName({
        candidates: ['desk'],
        rejectIds: ['desk'],
        fallback: '设备',
      }),
      '设备',
    )
  })
})
