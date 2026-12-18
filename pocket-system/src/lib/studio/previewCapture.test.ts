import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  acceptCaptureDataUrl,
  canStartStudioCapture,
  captureLooksBlank,
  captureLumaVariance,
  capturePayloadBytes,
  findStudioPreviewIframe,
  isPreviewCaptureRequest,
  parsePreviewCaptureResult,
  PREVIEW_CAPTURE_HOST_SOURCE,
  PREVIEW_CAPTURE_PREVIEW_SOURCE,
  PREVIEW_CAPTURE_RESULT_TYPE,
  PREVIEW_CAPTURE_TYPE,
  STUDIO_PREVIEW_IFRAME_SELECTORS,
  waitAnimationFrames,
} from './previewCapture.ts'

describe('studio previewCapture protocol', () => {
  it('accepts a host capture request', () => {
    assert.equal(
      isPreviewCaptureRequest({
        source: PREVIEW_CAPTURE_HOST_SOURCE,
        type: PREVIEW_CAPTURE_TYPE,
        id: 12,
      }),
      true,
    )
    assert.equal(isPreviewCaptureRequest({ type: PREVIEW_CAPTURE_TYPE }), false)
    assert.equal(
      isPreviewCaptureRequest({
        source: PREVIEW_CAPTURE_HOST_SOURCE,
        type: PREVIEW_CAPTURE_TYPE,
        id: '12',
      }),
      false,
    )
  })

  it('parses a preview capture result and drops non-image payloads', () => {
    assert.deepEqual(
      parsePreviewCaptureResult({
        source: PREVIEW_CAPTURE_PREVIEW_SOURCE,
        type: PREVIEW_CAPTURE_RESULT_TYPE,
        id: 3,
        dataUrl: 'data:image/jpeg;base64,abc',
      }),
      { id: 3, dataUrl: 'data:image/jpeg;base64,abc' },
    )
    assert.deepEqual(
      parsePreviewCaptureResult({
        source: PREVIEW_CAPTURE_PREVIEW_SOURCE,
        type: PREVIEW_CAPTURE_RESULT_TYPE,
        id: 3,
        dataUrl: 'https://example.com/x.jpg',
      }),
      { id: 3, dataUrl: null },
    )
    assert.equal(parsePreviewCaptureResult({ id: 1 }), null)
  })

  it('rejects tiny or blank capture payloads', async () => {
    const tiny = `data:image/jpeg;base64,${'A'.repeat(20)}`
    assert.ok(capturePayloadBytes(tiny) < 800)
    assert.equal(await acceptCaptureDataUrl(tiny), null)

    const white = new Uint8ClampedArray(32 * 32 * 4)
    for (let i = 0; i < white.length; i += 4) {
      white[i] = 255
      white[i + 1] = 255
      white[i + 2] = 255
      white[i + 3] = 255
    }
    assert.ok(captureLumaVariance(white) < 1)
    assert.equal(captureLooksBlank(white), true)

    const mixed = new Uint8ClampedArray(32 * 32 * 4)
    for (let i = 0; i < mixed.length; i += 4) {
      const on = Math.floor(i / 4 / 16) % 2 === 0
      mixed[i] = on ? 20 : 220
      mixed[i + 1] = on ? 40 : 200
      mixed[i + 2] = on ? 80 : 180
      mixed[i + 3] = 255
    }
    assert.equal(captureLooksBlank(mixed), false)

    const okUrl = `data:image/jpeg;base64,${'A'.repeat(2000)}`
    assert.equal(
      await acceptCaptureDataUrl(okUrl, { sample: async () => mixed }),
      okUrl,
    )
    assert.equal(
      await acceptCaptureDataUrl(okUrl, { sample: async () => white }),
      null,
    )
  })

  it('waits the requested animation frames', async () => {
    let n = 0
    const raf = (cb: FrameRequestCallback) => {
      n += 1
      cb(n)
      return n
    }
    await waitAnimationFrames(2, raf)
    assert.equal(n, 2)
  })

  it('keeps the Studio iframe capture selector', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const src = readFileSync(join(here, 'previewCapture.ts'), 'utf8')
    assert.match(src, /\.studio-preview-host iframe\.preview-frame/)
    assert.match(src, /\.studio-create-preview-pane iframe\.preview-frame/)
    assert.equal(
      STUDIO_PREVIEW_IFRAME_SELECTORS[0],
      '.studio-create-preview-pane iframe.preview-frame',
    )
  })

  it('finds the create-pane iframe before the empty host tree', () => {
    const seen: string[] = []
    const pane = { tagName: 'IFRAME' } as HTMLIFrameElement
    const found = findStudioPreviewIframe((sel) => {
      seen.push(sel)
      if (sel === '.studio-create-preview-pane iframe.preview-frame') return pane
      return null
    })
    assert.equal(found, pane)
    assert.deepEqual(seen, [STUDIO_PREVIEW_IFRAME_SELECTORS[0]])
  })

  it('uses the same host/preview source as the injected iframe bridge', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const runtime = readFileSync(join(here, '../runtime/sandboxBridges.ts'), 'utf8')
    assert.equal(PREVIEW_CAPTURE_HOST_SOURCE, 'sepzok-host')
    assert.equal(PREVIEW_CAPTURE_PREVIEW_SOURCE, 'sepzok-preview')
    assert.match(
      runtime,
      new RegExp(
        String.raw`d\.source !== '\$\{PREVIEW_CAPTURE_HOST_SOURCE\}' \|\| d\.type !== '\$\{PREVIEW_CAPTURE_TYPE\}'`,
      ),
    )
    assert.match(runtime, /source: '\$\{PREVIEW_CAPTURE_PREVIEW_SOURCE\}'/)
    assert.match(runtime, /type: '\$\{PREVIEW_CAPTURE_RESULT_TYPE\}'/)
  })

  it('starts capture while awaiting feedback, not while busy', () => {
    assert.equal(
      canStartStudioCapture({
        busy: false,
        captureBusy: false,
        captureImage: false,
      }),
      true,
    )
    assert.equal(
      canStartStudioCapture({
        busy: true,
        captureBusy: false,
        captureImage: false,
      }),
      false,
    )
    assert.equal(
      canStartStudioCapture({
        busy: false,
        captureBusy: true,
        captureImage: false,
      }),
      false,
    )
    assert.equal(
      canStartStudioCapture({
        busy: false,
        captureBusy: false,
        captureImage: true,
      }),
      false,
    )
  })
})
