import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { DETECT_ONDEVICE_FACE_ID } from './ids.ts'
import {
  OnDeviceDetectError,
  detectOnDeviceStill,
  normalizeDetectKinds,
  normalizeDetectSource,
} from './infer.ts'

describe('on-device detect infer', () => {
  it('accepts album and camera and rejects other sources', () => {
    assert.equal(normalizeDetectSource('album'), 'album')
    assert.equal(normalizeDetectSource('camera'), 'camera')
    assert.throws(() => normalizeDetectSource('dataUrl'), OnDeviceDetectError)
    assert.throws(() => normalizeDetectSource('file'), OnDeviceDetectError)
  })

  it('defaults kinds to installed packs and errors when an explicit pack is missing', () => {
    assert.deepEqual(normalizeDetectKinds(undefined, [DETECT_ONDEVICE_FACE_ID]), ['face'])
    assert.throws(
      () => normalizeDetectKinds(['object'], [DETECT_ONDEVICE_FACE_ID]),
      (err: unknown) => {
        assert.ok(err instanceof OnDeviceDetectError)
        assert.equal(err.code, 'need_engine')
        return true
      },
    )
    assert.throws(
      () => normalizeDetectKinds(undefined, []),
      (err: unknown) => {
        assert.ok(err instanceof OnDeviceDetectError)
        assert.equal(err.code, 'need_engine')
        return true
      },
    )
  })

  it('rejects missing detectRpc with need_installed and no cloud fallback', async () => {
    await assert.rejects(
      () => detectOnDeviceStill({ source: 'album' }),
      (err: unknown) => {
        assert.ok(err instanceof OnDeviceDetectError)
        assert.equal(err.code, 'need_installed')
        assert.doesNotMatch(err.message, /pocket\.ai|cloud|pocket-api|mlkit|yolov8/i)
        return true
      },
    )
  })

  it('throwFrom and waitFor keep native detail', () => {
    const src = readFileSync(new URL('./infer.ts', import.meta.url), 'utf8')
    assert.match(src, /parseOnDeviceBridgeError/)
    assert.match(src, /parsed\.detail/)
    assert.doesNotMatch(src, /new OnDeviceDetectError\(\s*ev\.error/)
  })
})
