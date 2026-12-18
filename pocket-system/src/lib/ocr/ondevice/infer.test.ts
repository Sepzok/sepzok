import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, it } from 'node:test'
import { OCR_ONDEVICE_ZH_ID } from './ids.ts'
import {
  OnDeviceOcrError,
  normalizeOcrSource,
  recognizeOnDeviceOcr,
  resolveOnDeviceOcrPackId,
} from './infer.ts'
import { markOnDeviceOcrPackActive, markOnDeviceOcrPackInstalled } from './prefs.ts'

const mem = new Map<string, string>()

function installStorage(): void {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key) {
      return mem.get(String(key)) ?? null
    },
    key(index) {
      return [...mem.keys()][index] ?? null
    },
    removeItem(key) {
      mem.delete(String(key))
    },
    setItem(key, value) {
      mem.set(String(key), String(value))
    },
  }
}

describe('on-device ocr infer', () => {
  beforeEach(() => {
    installStorage()
  })

  it('accepts album and camera and rejects other sources', () => {
    assert.equal(normalizeOcrSource('album'), 'album')
    assert.equal(normalizeOcrSource('camera'), 'camera')
    assert.throws(() => normalizeOcrSource('dataUrl'), OnDeviceOcrError)
    assert.throws(() => normalizeOcrSource('file'), OnDeviceOcrError)
  })

  it('rejects missing ocrRpc with a code and no cloud fallback', async () => {
    markOnDeviceOcrPackInstalled(OCR_ONDEVICE_ZH_ID)
    markOnDeviceOcrPackActive(OCR_ONDEVICE_ZH_ID)
    await assert.rejects(
      () => recognizeOnDeviceOcr({ source: 'album' }),
      (err: unknown) => {
        assert.ok(err instanceof OnDeviceOcrError)
        assert.equal(err.code, 'need_installed')
        assert.doesNotMatch(err.message, /pocket\.ai|cloud|pocket-api|mlkit/i)
        return true
      },
    )
  })

  it('requires an enabled installed pack', () => {
    assert.throws(() => resolveOnDeviceOcrPackId(), OnDeviceOcrError)
    markOnDeviceOcrPackInstalled(OCR_ONDEVICE_ZH_ID, { select: false })
    assert.throws(() => resolveOnDeviceOcrPackId(), OnDeviceOcrError)
    markOnDeviceOcrPackActive(OCR_ONDEVICE_ZH_ID)
    assert.equal(resolveOnDeviceOcrPackId(), OCR_ONDEVICE_ZH_ID)
  })

  it('throwFrom and waitFor keep native detail', () => {
    const src = readFileSync(new URL('./infer.ts', import.meta.url), 'utf8')
    assert.match(src, /parseOnDeviceBridgeError/)
    assert.match(src, /parsed\.detail/)
    assert.doesNotMatch(src, /new OnDeviceOcrError\(\s*ev\.error/)
  })
})
