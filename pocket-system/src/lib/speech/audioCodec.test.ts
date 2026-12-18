import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { base64ToBytes, bytesToBase64 } from './audioCodec.ts'
import { createPlayableAudioUrl, decodeAudioBase64, encodeAudioBase64 } from './audioCodecHost.ts'

describe('audioCodec', () => {
  it('round-trips bytes', () => {
    const src = new Uint8Array([1, 2, 200, 255])
    assert.deepEqual(base64ToBytes(bytesToBase64(src)), src)
  })

  it('host encode/decode falls back without a worker', async () => {
    const src = new Uint8Array([9, 8, 7, 6])
    const b64 = await encodeAudioBase64(src)
    const buf = await decodeAudioBase64(b64)
    assert.deepEqual(new Uint8Array(buf), src)
  })

  it('builds a blob URL instead of a data URL when Blob exists', async () => {
    const playable = await createPlayableAudioUrl('QQ==', 'audio/mpeg')
    assert.match(playable.url, /^(blob:|data:audio\/mpeg;base64,QQ==)/)
    assert.equal(playable.url.startsWith('data:'), false)
    playable.revoke()
  })
})
