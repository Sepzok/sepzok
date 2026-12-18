import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  fitTextareaToContent,
  observeTextareaFitWidth,
} from './fitTextareaToContent.ts'

function fakeTextarea(opts: {
  height: string
  contentHeight: number
  width?: number
}): HTMLTextAreaElement {
  const style = { height: opts.height }
  const el = {
    style,
    get scrollHeight() {
      return style.height === 'auto' ? opts.contentHeight : 999
    },
    getBoundingClientRect: () => ({ width: opts.width ?? 200 }),
  }
  return el as HTMLTextAreaElement
}

describe('fitTextareaToContent', () => {
  it('collapses then sets height to the wrapped content size', () => {
    const el = fakeTextarea({ height: '36px', contentHeight: 84 })
    fitTextareaToContent(el)
    assert.equal(el.style.height, '84px')
  })

  it('shrinks when content is shorter than the current box', () => {
    const el = fakeTextarea({ height: '160px', contentHeight: 36 })
    fitTextareaToContent(el)
    assert.equal(el.style.height, '36px')
  })

  it('no-ops on a missing node', () => {
    fitTextareaToContent(null)
  })
})

describe('observeTextareaFitWidth', () => {
  it('re-fits only when the observed width changes', () => {
    const calls: number[] = []
    let lastWidth = 180
    const el = {
      getBoundingClientRect: () => ({ width: lastWidth }),
    } as HTMLTextAreaElement
    const observers: Array<(entries: Array<{ contentRect: { width: number } }>) => void> =
      []
    const Original = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      constructor(
        cb: (entries: Array<{ contentRect: { width: number } }>) => void,
      ) {
        observers.push(cb)
      }
      observe() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver

    const stop = observeTextareaFitWidth(el, () => {
      calls.push(lastWidth)
    })
    assert.equal(calls.length, 0)
    observers[0]?.([{ contentRect: { width: 180 } }])
    assert.equal(calls.length, 0)
    lastWidth = 120
    observers[0]?.([{ contentRect: { width: 120 } }])
    assert.deepEqual(calls, [120])
    stop()
    globalThis.ResizeObserver = Original
  })
})
