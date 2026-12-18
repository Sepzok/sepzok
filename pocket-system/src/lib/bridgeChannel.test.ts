import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  addHostCustomEventListener,
  dispatchHostCustomEvent,
  dispatchHostEventBoth,
  isBridgeSource,
  legacyBridgeChannels,
  legacyPocketChannel,
} from './bridgeChannel.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
})

function installWindowBus() {
  const bus = new EventTarget()
  ;(globalThis as { window: EventTarget & typeof globalThis.window }).window = {
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus),
    dispatchEvent: bus.dispatchEvent.bind(bus),
  } as typeof globalThis.window
}

describe('bridgeChannel', () => {
  it('maps sepzok-* leftover to sepzap only', () => {
    assert.deepEqual(legacyBridgeChannels('sepzok-lan'), ['sepzod-lan'])
    assert.deepEqual(legacyBridgeChannels('sepzok-host-perm'), [
      'sepzod-host-perm',
    ])
    assert.deepEqual(legacyBridgeChannels('sepzod-lan'), [])
    assert.equal(legacyPocketChannel('sepzok-lan'), 'sepzod-lan')
    assert.equal(legacyPocketChannel('sepzod-lan'), 'sepzod-lan')
    assert.equal(legacyPocketChannel('pocket-lan'), null)
  })

  it('accepts current sepzod and leftover sepzap only', () => {
    assert.equal(isBridgeSource('sepzok-lan', 'sepzok-lan'), true)
    assert.equal(isBridgeSource('sepzod-lan', 'sepzok-lan'), true)
    assert.equal(isBridgeSource('suyzoy-lan', 'sepzok-lan'), false)
    assert.equal(isBridgeSource('zaoget-lan', 'sepzok-lan'), false)
    assert.equal(isBridgeSource('pocket-lan', 'sepzok-lan'), false)
    assert.equal(isBridgeSource('sepzok-share', 'sepzok-lan'), false)
  })

  it('listens on current and sepzap; ignores older gens', () => {
    installWindowBus()
    let n = 0
    const stop = addHostCustomEventListener('sepzok-lan-native', () => {
      n += 1
    })
    dispatchHostCustomEvent('sepzok-lan-native', { event: 'peerJoined' })
    window.dispatchEvent(
      new CustomEvent('sepzod-lan-native', { detail: { event: 'peerMoved' } }),
    )
    window.dispatchEvent(
      new CustomEvent('pocket-lan-native', { detail: { event: 'peerLeft' } }),
    )
    assert.equal(n, 2)
    stop()
    dispatchHostCustomEvent('sepzok-lan-native')
    assert.equal(n, 2)
  })

  it('dual-emits leftover sepzod-* only', () => {
    installWindowBus()
    let current = 0
    let sepzap = 0
    let pocket = 0
    window.addEventListener('sepzok-gateway-changed', () => {
      current += 1
    })
    window.addEventListener('sepzod-gateway-changed', () => {
      sepzap += 1
    })
    window.addEventListener('pocket-gateway-changed', () => {
      pocket += 1
    })
    dispatchHostEventBoth('sepzok-gateway-changed')
    assert.equal(current, 1)
    assert.equal(sepzap, 1)
    assert.equal(pocket, 0)
  })
})
