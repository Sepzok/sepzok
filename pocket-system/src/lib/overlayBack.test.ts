import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import {
  __resetOverlayBackForTests,
  dismissTopOverlay,
  lastOverlayDismissed,
  lastOverlaySkipped,
  overlayBackDepth,
  overlayBackLabels,
  overlayOccludesNativePreview,
  pushOverlayBack,
  subscribeOverlayBack,
} from './overlayBack.ts'

describe('overlayBack', () => {
  beforeEach(() => {
    __resetOverlayBackForTests()
  })

  it('dismisses the most recently pushed overlay first', () => {
    const seen: string[] = []
    const unA = pushOverlayBack(() => {
      seen.push('a')
      return true
    }, 'keep-a')
    pushOverlayBack(() => {
      seen.push('b')
      return true
    }, 'close-b')
    assert.deepEqual(overlayBackLabels(), ['keep-a', 'close-b'])
    assert.equal(overlayBackDepth(), 2)
    assert.equal(dismissTopOverlay(), true)
    assert.deepEqual(seen, ['b'])
    assert.equal(lastOverlayDismissed(), 'close-b')
    assert.deepEqual(lastOverlaySkipped(), [])
    assert.equal(overlayBackDepth(), 1)
    unA()
    assert.equal(overlayBackDepth(), 0)
    assert.equal(dismissTopOverlay(), false)
    assert.equal(lastOverlayDismissed(), null)
  })

  it('skips a handler that returns false and closes the next', () => {
    let closed = false
    pushOverlayBack(() => {
      closed = true
      return true
    }, 'keep')
    pushOverlayBack(() => false, 'skip')
    assert.equal(dismissTopOverlay(), true)
    assert.equal(closed, true)
    assert.equal(lastOverlayDismissed(), 'keep')
    assert.deepEqual(lastOverlaySkipped(), ['skip'])
    assert.equal(overlayBackDepth(), 0)
  })

  it('defaults unlabeled overlays to overlay', () => {
    pushOverlayBack(() => true)
    assert.deepEqual(overlayBackLabels(), ['overlay'])
    assert.equal(dismissTopOverlay(), true)
    assert.equal(lastOverlayDismissed(), 'overlay')
  })

  it('occludes native preview by default and can opt out', () => {
    const seen: number[] = []
    const unsub = subscribeOverlayBack(() => seen.push(overlayBackDepth()))
    pushOverlayBack(() => true, 'modal')
    assert.equal(overlayOccludesNativePreview(), true)
    pushOverlayBack(() => true, 'overlay-preview', { occludeNativePreview: false })
    assert.equal(overlayOccludesNativePreview(), true)
    assert.equal(dismissTopOverlay(), true)
    assert.equal(overlayOccludesNativePreview(), true)
    assert.equal(dismissTopOverlay(), true)
    assert.equal(overlayOccludesNativePreview(), false)
    unsub()
    assert.deepEqual(seen, [1, 2, 1, 0])
  })
})
