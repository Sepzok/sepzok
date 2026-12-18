import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  downscaleImageDataUrl,
  downscaleTargetSize,
  LLM_IMAGE_DOWNSCALE_SKIP_BYTES,
} from './downscaleImageDataUrl.ts'
import { estimateDataUrlBytes } from './messageContent.ts'

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('downscaleTargetSize', () => {
  it('keeps dimensions under max edge', () => {
    assert.deepEqual(downscaleTargetSize(800, 600, 1536), {
      width: 800,
      height: 600,
    })
  })

  it('scales long edge to max', () => {
    assert.deepEqual(downscaleTargetSize(3072, 2048, 1536), {
      width: 1536,
      height: 1024,
    })
  })
})

describe('downscaleImageDataUrl', () => {
  it('leaves tiny images unchanged when under skip threshold', async () => {
    const out = await downscaleImageDataUrl(TINY_PNG, {
      probeSize: async () => ({ width: 1, height: 1 }),
      encode: async () => {
        throw new Error('encode should not run for tiny images')
      },
    })
    assert.equal(out, TINY_PNG)
  })

  it('re-encodes oversized long-edge images via inject', async () => {
    const fakeJpeg =
      'data:image/jpeg;base64,' + 'A'.repeat(200)
    const out = await downscaleImageDataUrl(TINY_PNG, {
      skipBelowBytes: 1,
      probeSize: async () => ({ width: 4000, height: 3000 }),
      encode: async ({ width, height }) => {
        assert.equal(width, 1536)
        assert.equal(height, 1152)
        return fakeJpeg
      },
    })
    assert.equal(out, fakeJpeg)
  })

  it('re-encodes heavy payloads even when dimensions fit', async () => {
    // Build a data URL whose estimated bytes exceed skip threshold.
    const heavy =
      'data:image/png;base64,' +
      Buffer.alloc(LLM_IMAGE_DOWNSCALE_SKIP_BYTES + 1024).toString('base64')
    assert.ok(estimateDataUrlBytes(heavy) > LLM_IMAGE_DOWNSCALE_SKIP_BYTES)
    const fakeJpeg = 'data:image/jpeg;base64,' + 'B'.repeat(80)
    let encoded = false
    const out = await downscaleImageDataUrl(heavy, {
      probeSize: async () => ({ width: 800, height: 600 }),
      encode: async () => {
        encoded = true
        return fakeJpeg
      },
    })
    assert.equal(encoded, true)
    assert.equal(out, fakeJpeg)
  })

  it('passthrough without DOM when no inject', async () => {
    const out = await downscaleImageDataUrl(TINY_PNG)
    assert.equal(out, TINY_PNG)
  })
})
