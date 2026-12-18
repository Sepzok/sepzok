import assert from 'node:assert/strict'
import test from 'node:test'
import { installGamepadBridge } from './gamepadBridge.ts'

test('injected sepzok.gamepad subscribes and round-trips requests', () => {
  const script = installGamepadBridge()
  const listeners: unknown[] = []
  const posted: unknown[] = []
  const win = {
    __sepzokGamepadInjected: false,
    sepzok: {} as Record<string, unknown>,
    addEventListener(_type: string, fn: (ev: { data: unknown }) => void) {
      win._onMessage = fn
    },
    _onMessage: null as null | ((ev: { data: unknown }) => void),
  }
  const parent = {
    postMessage(data: unknown) {
      posted.push(data)
    },
  }
  // eslint-disable-next-line no-new-func
  const run = new Function('window', 'parent', script.replace(/^<script[^>]*>|<\/script>$/g, ''))
  run(win, parent)
  assert.equal(win.__sepzokGamepadInjected, true)
  const api = win.sepzok.gamepad as {
    subscribe: (fn: (evt: unknown) => void) => () => void
    getCapabilities: () => Promise<unknown>
    stop: () => Promise<unknown>
  }
  const unsub = api.subscribe((evt) => listeners.push(evt))
  assert.equal(listeners.length, 0)
  win._onMessage?.({
    data: { source: 'sepzok-gamepad', type: 'event', event: { type: 'frame', frame: { v: 1 } } },
  })
  assert.equal(listeners.length, 1)
  unsub()
  const pending = api.getCapabilities()
  assert.equal(posted.length, 1)
  const req = posted[0] as { id: number; method: string }
  win._onMessage?.({
    data: {
      source: 'sepzok-gamepad',
      type: 'response',
      id: req.id,
      result: { available: true, pads: [] },
    },
  })
  return pending.then((result) => {
    assert.deepEqual(result, { available: true, pads: [] })
    const stopPending = api.stop()
    assert.equal(posted.length, 2)
    const stopReq = posted[1] as { id: number; method: string }
    assert.equal(stopReq.method, 'stop')
    win._onMessage?.({
      data: { source: 'sepzok-gamepad', type: 'response', id: stopReq.id, result: { ok: true } },
    })
    return stopPending.then((stopped) => {
      assert.deepEqual(stopped, { ok: true })
    })
  })
})