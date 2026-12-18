import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  canHostMediaPick,
  handleMediaBridgeRequest,
  isMediaBridgeRequest,
} from './mediaBridgeHost.ts'

/** 1×1 PNG */
const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('mediaBridgeHost', () => {
  it('accepts pick, ingest, and getCapabilities requests', () => {
    assert.equal(
      isMediaBridgeRequest({
        source: 'sepzok-media',
        type: 'request',
        id: 1,
        method: 'pick',
        params: { source: 'camera' },
      }),
      true,
    )
    assert.equal(
      isMediaBridgeRequest({
        source: 'sepzok-media',
        type: 'request',
        id: 2,
        method: 'getCapabilities',
      }),
      true,
    )
    assert.equal(
      isMediaBridgeRequest({
        source: 'sepzok-media',
        type: 'request',
        id: 5,
        method: 'ingest',
        params: { dataUrls: [TINY_PNG] },
      }),
      true,
    )
    assert.equal(
      isMediaBridgeRequest({
        source: 'sepzok-media',
        type: 'request',
        id: 4,
        method: 'scanQr',
      }),
      true,
    )
    assert.equal(
      isMediaBridgeRequest({
        source: 'sepzap-share',
        type: 'request',
        id: 1,
        method: 'pick',
      }),
      false,
    )
  })

  it('hosts media pick on native shell and browser top window', () => {
    const g = globalThis as {
      location?: { hostname?: string }
      window?: Window & typeof globalThis
    }
    const prevHost = g.location?.hostname
    const prevWindow = g.window
    try {
      const browserWin = { top: null as unknown as Window }
      browserWin.top = browserWin as unknown as Window
      ;(globalThis as { window: typeof browserWin }).window = browserWin
      ;(globalThis as { location: { hostname: string } }).location = {
        hostname: 'localhost',
      }
      assert.equal(canHostMediaPick(), true)
      ;(globalThis as { location: { hostname: string } }).location = {
        hostname: 'appassets.androidplatform.net',
      }
      assert.equal(canHostMediaPick(), true)
    } finally {
      if (typeof prevHost === 'string') {
        ;(globalThis as { location: { hostname: string } }).location = {
          hostname: prevHost,
        }
      }
      if (prevWindow !== undefined) {
        ;(globalThis as { window?: Window & typeof globalThis }).window = prevWindow
      } else {
        delete (globalThis as { window?: Window & typeof globalThis }).window
      }
    }
  })

  it('returns camera, album, and ingest when the plugin is injected', async () => {
    const result = await handleMediaBridgeRequest({
      source: 'sepzok-media',
      type: 'request',
      id: 3,
      method: 'getCapabilities',
    })
    assert.equal((result as { camera: boolean }).camera, true)
    assert.equal((result as { album: boolean }).album, true)
    assert.equal((result as { ingest: boolean }).ingest, true)
    assert.equal((result as { paste: boolean }).paste, true)
    assert.equal((result as { drop: boolean }).drop, true)
    assert.equal(typeof (result as { scanQr: boolean }).scanQr, 'boolean')
    assert.deepEqual((result as { purposes: string[] }).purposes, [
      'display',
      'send',
      'llm',
    ])
    assert.ok(
      (result as { displayMaxBytes: number }).displayMaxBytes > 4 * 1024 * 1024,
    )
  })

  it('ingests a paste data URL with the same image shape as pick', async () => {
    const result = (await handleMediaBridgeRequest({
      source: 'sepzok-media',
      type: 'request',
      id: 6,
      method: 'ingest',
      params: { dataUrls: [TINY_PNG], purpose: 'llm', maxCount: 1 },
    })) as { images: Array<{ dataUrl: string; mime: string; name?: string }> }
    assert.equal(result.images.length, 1)
    assert.match(result.images[0]!.dataUrl, /^data:image\//)
    assert.match(result.images[0]!.mime, /^image\//)
  })

  it('rejects non-image ingest payloads instead of empty success', async () => {
    await assert.rejects(
      () =>
        handleMediaBridgeRequest({
          source: 'sepzok-media',
          type: 'request',
          id: 7,
          method: 'ingest',
          params: { dataUrls: ['data:text/plain;base64,YQ=='] },
        }),
      /图片/,
    )
  })

  it('returns empty images when ingest has no payload', async () => {
    const result = (await handleMediaBridgeRequest({
      source: 'sepzok-media',
      type: 'request',
      id: 8,
      method: 'ingest',
      params: {},
    })) as { images: unknown[] }
    assert.deepEqual(result.images, [])
  })
})
