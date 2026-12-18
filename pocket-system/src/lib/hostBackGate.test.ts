import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  __resetHostBackGateForTests,
  hasHostBackInner,
  installHostBackGate,
  registerHostBackInner,
  runHostBackGate,
} from './hostBackGate.ts'
import { resolveHostBackJsResult } from './navHistory.ts'
import type { ZaogetBackWindow } from './backTrace.ts'

const originalWindow = (globalThis as { window?: unknown }).window

function mockWindow(): ZaogetBackWindow {
  const w = {} as ZaogetBackWindow
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: w,
  })
  return w
}

beforeEach(() => {
  __resetHostBackGateForTests()
  mockWindow()
})

afterEach(() => {
  __resetHostBackGateForTests()
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: originalWindow,
  })
})

describe('hostBackGate', () => {
  it('returns home when the inner handler is missing', () => {
    assert.equal(runHostBackGate(null), 'home')
    const w = mockWindow()
    installHostBackGate(w)
    assert.equal(typeof w.__sepzokHandleBack, 'function')
    assert.equal(w.__sepzokHandleBack?.(), 'home')
    assert.equal(resolveHostBackJsResult(w.__sepzokHandleBack), 'home')
  })

  it('keeps the gate function after the inner handler unregisters', () => {
    const w = mockWindow()
    installHostBackGate(w)
    const unregister = registerHostBackInner(() => false)
    assert.equal(hasHostBackInner(), true)
    assert.equal(w.__sepzokHandleBack?.(), false)
    assert.equal(resolveHostBackJsResult(w.__sepzokHandleBack), 'exit')
    unregister()
    assert.equal(hasHostBackInner(), false)
    assert.equal(typeof w.__sepzokHandleBack, 'function')
    assert.equal(w.__sepzokHandleBack?.(), 'home')
    assert.equal(resolveHostBackJsResult(w.__sepzokHandleBack), 'home')
  })

  it('maps a live inner true to handled, not home', () => {
    const w = mockWindow()
    installHostBackGate(w)
    registerHostBackInner(() => true)
    assert.equal(w.__sepzokHandleBack?.(), true)
    assert.equal(resolveHostBackJsResult(w.__sepzokHandleBack), '1')
  })
})
