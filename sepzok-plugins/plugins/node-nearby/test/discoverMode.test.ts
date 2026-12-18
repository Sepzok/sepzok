import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  discoverModeI18nKey,
  parseDiscoverChannels,
  parseDiscoverMode,
  parseDiscoverTransport,
  resolveDiscoverMode,
} from '../web/discoverMode.ts'

describe('replica discoverMode', () => {
  it('maps ble / lan / scan like native status', () => {
    assert.equal(
      resolveDiscoverMode({
        bleAvailable: true,
        bleAdvertising: true,
        running: true,
      }),
      'ble',
    )
    assert.equal(
      resolveDiscoverMode({
        bleAvailable: true,
        bleAdvertising: false,
        running: true,
      }),
      'lan_multicast',
    )
    assert.equal(
      resolveDiscoverMode({
        bleAvailable: false,
        bleAdvertising: false,
        running: false,
      }),
      'scan_only',
    )
    assert.equal(
      resolveDiscoverMode({
        bleAvailable: true,
        bleAdvertising: true,
        running: true,
        transport: 'lan_multicast',
      }),
      'lan_multicast',
    )
  })

  it('parses wire only; missing fields stay null (no guessed label)', () => {
    assert.equal(parseDiscoverMode('ble'), 'ble')
    assert.equal(parseDiscoverMode('lan_multicast'), 'lan_multicast')
    assert.equal(parseDiscoverMode('scan_only'), 'scan_only')
    assert.equal(parseDiscoverMode(undefined), null)
    assert.equal(parseDiscoverMode(''), null)
    assert.equal(parseDiscoverMode('wifi'), null)
    assert.equal(parseDiscoverTransport('ble'), 'ble')
    assert.equal(parseDiscoverTransport('lan_multicast'), 'lan_multicast')
    assert.equal(parseDiscoverTransport('scan_only'), null)
    assert.equal(discoverModeI18nKey(null), null)
    assert.equal(discoverModeI18nKey('ble'), 'chrome.home.discoverModeBle')
    assert.equal(
      discoverModeI18nKey('lan_multicast'),
      'chrome.home.discoverModeLan',
    )
    assert.equal(discoverModeI18nKey('scan_only'), 'chrome.home.discoverModeScan')
  })

  it('parses independent discover channels (both may be on)', () => {
    assert.deepEqual(parseDiscoverChannels({ discover_ble: true, discover_lan: true }), {
      ble: true,
      lan: true,
    })
    assert.deepEqual(parseDiscoverChannels({ discover_ble: false, discover_lan: true }), {
      ble: false,
      lan: true,
    })
    assert.deepEqual(parseDiscoverChannels({ discover_transport: 'lan_multicast' }), {
      ble: false,
      lan: true,
    })
    assert.deepEqual(parseDiscoverChannels({ discover_transport: 'ble' }), {
      ble: true,
      lan: false,
    })
    assert.deepEqual(parseDiscoverChannels({}), { ble: true, lan: true })
  })
})
