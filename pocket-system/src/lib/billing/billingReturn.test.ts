import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { onBillingReturn } from './billingReturn.ts'

describe('onBillingReturn', () => {
  let calls = 0
  let visibility: DocumentVisibilityState = 'visible'
  const bus = new EventTarget()
  const originalWindow = (globalThis as { window?: unknown }).window
  const originalDocument = (globalThis as { document?: unknown }).document

  beforeEach(() => {
    calls = 0
    visibility = 'hidden'
    const doc = {
      get visibilityState() {
        return visibility
      },
      addEventListener: bus.addEventListener.bind(bus),
      removeEventListener: bus.removeEventListener.bind(bus),
    }
    ;(globalThis as { window: EventTarget }).window = bus as unknown as EventTarget & {
      addEventListener: typeof bus.addEventListener
      removeEventListener: typeof bus.removeEventListener
      dispatchEvent: typeof bus.dispatchEvent
    }
    Object.assign(globalThis.window as EventTarget, {
      addEventListener: bus.addEventListener.bind(bus),
      removeEventListener: bus.removeEventListener.bind(bus),
      dispatchEvent: bus.dispatchEvent.bind(bus),
    })
    ;(globalThis as { document: typeof doc }).document = doc
  })

  afterEach(() => {
    if (originalWindow !== undefined) {
      ;(globalThis as { window?: unknown }).window = originalWindow
    }
    if (originalDocument !== undefined) {
      ;(globalThis as { document?: unknown }).document = originalDocument
    }
  })

  it('fires on sepzok:billing-return and visible visibilitychange', () => {
    const off = onBillingReturn(() => {
      calls += 1
    })
    bus.dispatchEvent(new Event('sepzok:billing-return'))
    assert.equal(calls, 1)
    visibility = 'hidden'
    bus.dispatchEvent(new Event('visibilitychange'))
    assert.equal(calls, 1)
    visibility = 'visible'
    bus.dispatchEvent(new Event('visibilitychange'))
    assert.equal(calls, 2)
    off()
    bus.dispatchEvent(new Event('sepzok:billing-return'))
    assert.equal(calls, 2)
  })
})