import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  SHARE_BRIDGE_SAFE_BYTES,
  bytesToBase64,
  shareTextFile,
} from './shareOutbound.ts'

const originalLocation = globalThis.location

afterEach(() => {
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: originalLocation,
  })
})

describe('bytesToBase64', () => {
  it('matches btoa for ascii bytes', () => {
    const text = 'hello pocket'
    const bytes = new TextEncoder().encode(text)
    assert.equal(bytesToBase64(bytes), btoa(text))
  })

  it('encodes longer buffers without throwing', () => {
    const bytes = new Uint8Array(100_000)
    bytes.fill(65)
    const out = bytesToBase64(bytes)
    assert.equal(atob(out).length, 100_000)
  })
})

describe('shareTextFile', () => {
  it('rejects oversized packs on the installed Android app', async () => {
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      value: { hostname: 'appassets.androidplatform.net' },
    })
    const text = 'x'.repeat(SHARE_BRIDGE_SAFE_BYTES + 8)
    await assert.rejects(
      () =>
        shareTextFile({
          name: 'pocket-diagnostic.json',
          mimeType: 'application/json',
          text,
        }),
      (err: Error) => {
        assert.match(err.message, /太大|too large/i)
        return true
      },
    )
  })
})
