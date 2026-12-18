import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CAMERA_DEFAULT_MAX_EDGE,
  CAMERA_MAX_MAX_EDGE,
  CAMERA_MIN_MAX_EDGE,
  DETECT_MAX_EDGE,
  InferBusyGate,
  clampCameraMaxEdge,
  clampNormBox,
  coverCropInFrame,
  mapFrameBoxToCover,
  normalizeFacing,
  scaleSizeToMaxEdge,
} from './hostCameraGeometry.ts'

describe('hostCameraGeometry', () => {
  it('clamps camera maxEdge and facing', () => {
    assert.equal(clampCameraMaxEdge(undefined), CAMERA_DEFAULT_MAX_EDGE)
    assert.equal(clampCameraMaxEdge(80), CAMERA_MIN_MAX_EDGE)
    assert.equal(clampCameraMaxEdge(2000), CAMERA_MAX_MAX_EDGE)
    assert.equal(clampCameraMaxEdge(480), 480)
    assert.equal(normalizeFacing('user', 'environment'), 'user')
    assert.equal(normalizeFacing('environment', 'user'), 'environment')
    assert.equal(normalizeFacing('front', 'user'), 'user')
    assert.equal(DETECT_MAX_EDGE, 320)
  })

  it('scales the long edge and never exceeds 320 for detect', () => {
    assert.deepEqual(scaleSizeToMaxEdge(640, 480, DETECT_MAX_EDGE), {
      width: 320,
      height: 240,
    })
    assert.deepEqual(scaleSizeToMaxEdge(240, 320, DETECT_MAX_EDGE), {
      width: 240,
      height: 320,
    })
    assert.deepEqual(scaleSizeToMaxEdge(200, 160, DETECT_MAX_EDGE), {
      width: 200,
      height: 160,
    })
  })

  it('maps cover crop portrait video onto a landscape wrap and back', () => {
    const portraitToLandscape = coverCropInFrame(720, 1280, 1280, 720)
    assert.equal(portraitToLandscape.w, 1)
    assert.ok(portraitToLandscape.h < 1)
    assert.ok(portraitToLandscape.y > 0)
    const mapped = mapFrameBoxToCover(
      { x: 0.2, y: portraitToLandscape.y, w: 0.3, h: portraitToLandscape.h * 0.4 },
      720,
      1280,
      1280,
      720,
    )
    assert.ok(mapped.x >= -0.01 && mapped.x <= 1.01)
    assert.ok(mapped.w > 0)
    const clamped = clampNormBox(mapped)
    assert.ok(clamped.x >= 0 && clamped.x + clamped.w <= 1)
    assert.ok(clamped.y >= 0 && clamped.y + clamped.h <= 1)
  })

  it('maps cover crop landscape video onto a portrait wrap', () => {
    const landscapeToPortrait = coverCropInFrame(1280, 720, 720, 1280)
    assert.ok(landscapeToPortrait.w < 1)
    assert.equal(landscapeToPortrait.h, 1)
    assert.ok(landscapeToPortrait.x > 0)
    const mapped = mapFrameBoxToCover(
      { x: landscapeToPortrait.x, y: 0.1, w: landscapeToPortrait.w * 0.4, h: 0.2 },
      1280,
      720,
      720,
      1280,
    )
    const clamped = clampNormBox(mapped)
    assert.ok(clamped.x >= 0 && clamped.x + clamped.w <= 1)
    assert.ok(clamped.y >= 0 && clamped.y + clamped.h <= 1)
  })

  it('keeps bitmap-full boxes uncropped when wrap matches the frame', () => {
    const box = { x: 0.2, y: 0.3, w: 0.1, h: 0.15 }
    const mapped = mapFrameBoxToCover(box, 480, 640, 480, 640)
    assert.ok(Math.abs(mapped.x - box.x) < 1e-6)
    assert.ok(Math.abs(mapped.y - box.y) < 1e-6)
    assert.ok(Math.abs(mapped.w - box.w) < 1e-6)
    assert.ok(Math.abs(mapped.h - box.h) < 1e-6)
  })

  it('drops a second infer while one is in flight', () => {
    const gate = new InferBusyGate()
    assert.equal(gate.tryBegin(), true)
    assert.equal(gate.tryBegin(), false)
    gate.end()
    assert.equal(gate.tryBegin(), true)
  })
})
