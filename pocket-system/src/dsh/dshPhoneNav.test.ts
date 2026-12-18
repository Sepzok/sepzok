import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DSH_PHONE_NAV_SOURCE,
  isDshPhoneNavMessage,
  postDshPhoneNav,
} from './dshPhoneNav.ts'

describe('dshPhoneNav', () => {
  it('accepts back / home / recent / reload and rejects other shapes', () => {
    assert.equal(
      isDshPhoneNavMessage({
        source: DSH_PHONE_NAV_SOURCE,
        type: 'phone-nav',
        action: 'back',
      }),
      true,
    )
    assert.equal(
      isDshPhoneNavMessage({
        source: DSH_PHONE_NAV_SOURCE,
        type: 'phone-nav',
        action: 'home',
      }),
      true,
    )
    assert.equal(
      isDshPhoneNavMessage({
        source: DSH_PHONE_NAV_SOURCE,
        type: 'phone-nav',
        action: 'recent',
      }),
      true,
    )
    assert.equal(
      isDshPhoneNavMessage({
        source: DSH_PHONE_NAV_SOURCE,
        type: 'phone-nav',
        action: 'reload',
      }),
      true,
    )
    assert.equal(
      isDshPhoneNavMessage({
        source: DSH_PHONE_NAV_SOURCE,
        type: 'phone-nav',
        action: 'power',
      }),
      false,
    )
    assert.equal(
      isDshPhoneNavMessage({
        source: 'other',
        type: 'phone-nav',
        action: 'back',
      }),
      false,
    )
    assert.equal(isDshPhoneNavMessage(null), false)
  })

  it('postDshPhoneNav posts the contract envelope to the target window', () => {
    const posted: unknown[] = []
    const target = {
      postMessage(data: unknown) {
        posted.push(data)
      },
    } as unknown as Window
    postDshPhoneNav('back', target)
    assert.deepEqual(posted, [
      {
        source: DSH_PHONE_NAV_SOURCE,
        type: 'phone-nav',
        action: 'back',
      },
    ])
    postDshPhoneNav('home', null)
    assert.equal(posted.length, 1)
  })
})
