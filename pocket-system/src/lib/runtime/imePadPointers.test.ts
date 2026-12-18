import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { IME_PAD_POINTERS_SCRIPT, ImePadPointerTracker } from './imePadPointers.ts'
import { installImeBridge } from './imeBridge.ts'

describe('ImePadPointerTracker', () => {
  it('presses two keys from two pointers', () => {
    const tracker = new ImePadPointerTracker<object>()
    const t = {}
    const h = {}
    assert.equal(tracker.down(0, t), 'press')
    assert.equal(tracker.down(1, h), 'press')
    assert.equal(tracker.up(0), 'release')
    assert.equal(tracker.up(1), 'release')
    assert.equal(tracker.empty, true)
  })

  it('second finger still registers while the first is held', () => {
    const tracker = new ImePadPointerTracker<object>()
    const n = {}
    const i = {}
    tracker.down(0, n)
    assert.equal(tracker.down(1, i), 'press')
    assert.equal(tracker.up(1), 'release')
    assert.equal(tracker.up(0), 'release')
  })

  it('miss does not press', () => {
    const tracker = new ImePadPointerTracker<object>()
    assert.equal(tracker.down(0, null), null)
    assert.equal(tracker.empty, true)
  })

  it('two pointers on the same key press once', () => {
    const tracker = new ImePadPointerTracker<object>()
    const space = {}
    assert.equal(tracker.down(0, space), 'press')
    assert.equal(tracker.down(1, space), null)
    assert.equal(tracker.up(0), null)
    assert.equal(tracker.up(1), 'release')
  })

  it('cancelAll releases every held key', () => {
    const tracker = new ImePadPointerTracker<object>()
    const q = {}
    const w = {}
    tracker.down(0, q)
    tracker.down(1, w)
    assert.deepEqual(tracker.cancelAll(), [q, w])
    assert.equal(tracker.empty, true)
  })
})

describe('IME_PAD_POINTERS_SCRIPT', () => {
  it('is installed by the ime bridge', () => {
    const html = installImeBridge()
    assert.match(html, /__sepzokImePadPointers/)
    assert.match(html, /data-ime-hold/)
    assert.match(html, /isTrusted/)
    assert.match(html, /\.ime-key, \.key/)
    assert.ok(html.includes(IME_PAD_POINTERS_SCRIPT))
  })
})
