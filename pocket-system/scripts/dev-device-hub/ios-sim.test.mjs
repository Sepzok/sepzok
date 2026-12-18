import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DEFAULT_IOS_SIMULATOR_NAME,
  iosSimulatorLabelMatches,
  pickDefaultIosSimulatorUdid,
  sortIosSimulatorDevices,
} from './ios-sim.mjs'

describe('ios simulator default', () => {
  it('matches iPhone 17e without taking iPhone 17 / Pro', () => {
    assert.equal(DEFAULT_IOS_SIMULATOR_NAME, 'iPhone 17e')
    assert.equal(
      iosSimulatorLabelMatches('iPhone 17e (iOS-26-0)', 'iPhone 17e'),
      true,
    )
    assert.equal(
      iosSimulatorLabelMatches('iPhone 17 (iOS-26-0)', 'iPhone 17e'),
      false,
    )
    assert.equal(
      iosSimulatorLabelMatches('iPhone 17 Pro (iOS-26-0)', 'iPhone 17e'),
      false,
    )
  })

  it('picks iPhone 17e udid by default', () => {
    const devices = [
      {
        udid: 'pro',
        name: 'iPhone 17 Pro (iOS-26-0)',
        state: 'Shutdown',
      },
      {
        udid: '17e',
        name: 'iPhone 17e (iOS-26-0)',
        state: 'Shutdown',
      },
      {
        udid: '17',
        name: 'iPhone 17 (iOS-26-0)',
        state: 'Booted',
      },
    ]
    assert.equal(pickDefaultIosSimulatorUdid(devices), '17e')
    assert.equal(
      pickDefaultIosSimulatorUdid([
        { udid: '17e-a', name: 'iPhone 17e (A)', state: 'Shutdown' },
        { udid: '17e-b', name: 'iPhone 17e (B)', state: 'Booted' },
      ]),
      '17e-b',
    )
    assert.equal(
      pickDefaultIosSimulatorUdid([
        { udid: 'only', name: 'iPhone SE (3rd generation)', state: 'Shutdown' },
      ]),
      'only',
    )
  })

  it('sorts preferred name to the front', () => {
    const sorted = sortIosSimulatorDevices([
      { udid: 'pro', name: 'iPhone 17 Pro (iOS-26-0)', state: 'Shutdown' },
      { udid: '17e', name: 'iPhone 17e (iOS-26-0)', state: 'Shutdown' },
    ])
    assert.equal(sorted[0].udid, '17e')
  })
})
