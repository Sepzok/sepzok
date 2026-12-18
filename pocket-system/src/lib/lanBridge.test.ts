import assert from 'node:assert/strict'
import test from 'node:test'
import {
  currentLanBridge,
  registerLanBridge,
  type LanBridge,
  type LanBridgeRequest,
} from './lanBridge.ts'

function bridgeNamed(name: string): LanBridge {
  return {
    isLanBridgeRequest(data: unknown): data is LanBridgeRequest {
      return Boolean(data) && (data as { bridge?: string }).bridge === name
    },
    async handleLanBridgeRequest() {
      return name
    },
    subscribeLanHostEvents() {
      return () => {}
    },
  }
}

test('lan bridge lookup is empty until register and clears only the current bridge', async () => {
  assert.equal(currentLanBridge(), null)
  const first = bridgeNamed('first')
  const unregisterFirst = registerLanBridge(first)
  const current = currentLanBridge()
  assert.equal(current, first)
  assert.equal(current?.isLanBridgeRequest({ bridge: 'first' }), true)
  assert.equal(await current?.handleLanBridgeRequest('app', {
    source: 'sepzap-lan',
    type: 'request',
    id: 1,
    method: 'isAvailable',
  }), 'first')
  assert.equal(typeof current?.subscribeLanHostEvents, 'function')
  const second = bridgeNamed('second')
  const unregisterSecond = registerLanBridge(second)
  assert.equal(currentLanBridge(), second)
  unregisterFirst()
  assert.equal(currentLanBridge(), second)
  unregisterSecond()
  assert.equal(currentLanBridge(), null)
})
