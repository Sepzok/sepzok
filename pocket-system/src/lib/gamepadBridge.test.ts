import assert from 'node:assert/strict'
import test from 'node:test'
import {
  currentGamepadBridge,
  registerGamepadBridge,
  type GamepadBridge,
  type GamepadBridgeRequest,
} from './gamepadBridge.ts'

function bridgeNamed(name: string): GamepadBridge {
  return {
    isGamepadBridgeRequest(data: unknown): data is GamepadBridgeRequest {
      return Boolean(data) && (data as { tag?: string }).tag === name
    },
    async handleGamepadBridgeRequest() {
      return name
    },
    subscribeGamepadHostEvents() {
      return () => {}
    },
  }
}

test('gamepad bridge lookup is empty until register and clears only the current bridge', async () => {
  assert.equal(currentGamepadBridge(), null)
  const first = bridgeNamed('first')
  const unregisterFirst = registerGamepadBridge(first)
  const current = currentGamepadBridge()
  assert.equal(current, first)
  assert.equal(await current?.handleGamepadBridgeRequest('app', {
    source: 'sepzok-gamepad',
    type: 'request',
    id: 1,
    method: 'getCapabilities',
  }), 'first')
  const second = bridgeNamed('second')
  const unregisterSecond = registerGamepadBridge(second)
  assert.equal(currentGamepadBridge(), second)
  unregisterFirst()
  assert.equal(currentGamepadBridge(), second)
  unregisterSecond()
  assert.equal(currentGamepadBridge(), null)
})