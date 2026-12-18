import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  exitHostApp,
  hostBridgeTokenForExit,
} from './exitHostApp.ts'

describe('exitHostApp', () => {
  it('reads the host bridge token', () => {
    assert.equal(hostBridgeTokenForExit({ __sepzokHostBridgeToken: ' tok ' }), 'tok')
    assert.equal(hostBridgeTokenForExit(undefined), '')
    assert.equal(hostBridgeTokenForExit({}), '')
  })

  it('invokes exitApp on Android and macOS bridge objects with the token', () => {
    const androidCalls: unknown[] = []
    const androidBridge = {
      exitApp(this: unknown, token?: string) {
        androidCalls.push({ isBridge: this === androidBridge, token })
      },
    }
    assert.equal(
      exitHostApp({
        SepzokAndroid: androidBridge,
        __sepzokHostBridgeToken: 'tok-android',
      }),
      'bridge',
    )
    assert.deepEqual(androidCalls, [{ isBridge: true, token: 'tok-android' }])

    const macCalls: unknown[] = []
    const macBridge = {
      exitApp(this: unknown, token?: string) {
        macCalls.push({ isBridge: this === macBridge, token })
      },
    }
    assert.equal(
      exitHostApp({
        SepzokMac: macBridge,
        __sepzokHostBridgeToken: 'tok-mac',
      }),
      'bridge',
    )
    assert.deepEqual(macCalls, [{ isBridge: true, token: 'tok-mac' }])
  })

  it('stays in the blocking gate on iOS and web without pretending window.close works', () => {
    let closed = false
    assert.equal(
      exitHostApp({
        SepzokIos: {},
        close: () => {
          closed = true
        },
      } as never),
      'stay',
    )
    assert.equal(closed, false)

    assert.equal(
      exitHostApp({
        close: () => {
          closed = true
        },
      } as never),
      'stay',
    )
    assert.equal(closed, false)
  })
})
