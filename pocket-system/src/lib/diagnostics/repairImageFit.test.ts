import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  REPAIR_IMAGE_MAX_EDGE,
  REPAIR_IMAGE_MIN_EDGE,
  captureDomPixelSize,
  isRepairScreenshotEnough,
  longEdge,
  readDevicePixelSize,
  repairImageMaxEdge,
} from './repairImageFit.ts'

describe('repairImageFit', () => {
  it('reads CSS size times device pixel ratio', () => {
    assert.deepEqual(
      readDevicePixelSize({
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 3,
      }),
      { width: 1170, height: 2532 },
    )
  })

  it('caps the long edge for a tall phone without asking to upscale the shot', () => {
    const device = { width: 1080, height: 2340 }
    assert.equal(repairImageMaxEdge({ device }), REPAIR_IMAGE_MAX_EDGE)
    assert.equal(
      repairImageMaxEdge({ device, image: { width: 720, height: 1560 } }),
      1280,
    )
    assert.equal(
      repairImageMaxEdge({
        device: { width: 720, height: 1280 },
        image: { width: 400, height: 800 },
      }),
      800,
    )
  })

  it('treats a native 720-wide portrait shot as enough on a 1080p phone', () => {
    const device = { width: 1080, height: 2340 }
    assert.equal(
      isRepairScreenshotEnough({
        device,
        image: { width: 720, height: 1560 },
      }),
      true,
    )
    assert.equal(
      isRepairScreenshotEnough({
        device,
        image: { width: 331, height: 720 },
      }),
      false,
    )
  })

  it('sizes the DOM capture to device pixels, then the repair cap', () => {
    const oneX = captureDomPixelSize({
      innerWidth: 360,
      innerHeight: 640,
      devicePixelRatio: 1,
    })
    assert.deepEqual(oneX, { width: 360, height: 640 })
    const twoX = captureDomPixelSize({
      innerWidth: 390,
      innerHeight: 844,
      devicePixelRatio: 2,
    })
    assert.equal(
      longEdge(twoX),
      repairImageMaxEdge({ device: { width: 780, height: 1688 } }),
    )
    const threeX = captureDomPixelSize({
      innerWidth: 390,
      innerHeight: 844,
      devicePixelRatio: 3,
    })
    assert.equal(longEdge(threeX), REPAIR_IMAGE_MAX_EDGE)
    assert.ok(threeX.width < 1170)
    assert.equal(REPAIR_IMAGE_MIN_EDGE, 720)
  })
})
