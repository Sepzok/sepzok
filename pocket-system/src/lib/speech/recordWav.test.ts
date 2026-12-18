import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { base64ToBytes, bytesToBase64 } from './audioCodec.ts'
import {
  downsampleToRate,
  encodeRecordedPcm,
  encodeWavPcmS16le,
  floatToS16,
  isMicPermissionDenied,
  isMicPermissionError,
  isMicSourceBusy,
  MicPermissionError,
  WAV_TARGET_RATE,
  wavFromPeerPcmChunks,
} from '../../../plugins/speech-capture/web/recordWav.ts'

describe('wavFromPeerPcmChunks', () => {
  it('joins slices from the hold into one wav', () => {
    const first = new Int16Array([1, 2])
    const second = new Int16Array([3])
    const wav = wavFromPeerPcmChunks(
      [
        bytesToBase64(new Uint8Array(first.buffer, first.byteOffset, first.byteLength)),
        bytesToBase64(new Uint8Array(second.buffer, second.byteOffset, second.byteLength)),
      ],
      WAV_TARGET_RATE,
    )
    const bytes = base64ToBytes(wav.audioBase64)
    assert.equal(String.fromCharCode(...bytes.subarray(0, 4)), 'RIFF')
    assert.equal(wav.pcmBytes, 6)
  })
})

describe('encodeWavPcmS16le', () => {
  it('writes canonical pcm_s16le header', () => {
    const pcm = new Int16Array([0, 1000, -1000])
    const wav = encodeWavPcmS16le(pcm, WAV_TARGET_RATE)
    const ascii = (start: number, n: number) =>
      String.fromCharCode(...wav.subarray(start, start + n))
    assert.equal(ascii(0, 4), 'RIFF')
    assert.equal(ascii(8, 4), 'WAVE')
    assert.equal(ascii(12, 4), 'fmt ')
    assert.equal(ascii(36, 4), 'data')
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength)
    assert.equal(view.getUint16(20, true), 1)
    assert.equal(view.getUint16(22, true), 1)
    assert.equal(view.getUint32(24, true), WAV_TARGET_RATE)
    assert.equal(view.getUint16(34, true), 16)
    assert.equal(view.getUint32(40, true), pcm.byteLength)
    assert.equal(wav.length, 44 + pcm.byteLength)
  })
})

describe('downsample + encodeRecordedPcm', () => {
  it('downsamples 48k to 16k', () => {
    const input = new Float32Array(4800)
    for (let i = 0; i < input.length; i++) input[i] = i % 2 ? 0.2 : -0.2
    const down = downsampleToRate(input, 48_000, 16_000)
    assert.equal(down.length, 1600)
  })

  it('encodes chunks to wav base64', () => {
    const chunk = new Float32Array(160)
    chunk.fill(0.1)
    const encoded = encodeRecordedPcm([chunk], 16_000, 16_000)
    assert.equal(encoded.format, 'wav')
    assert.equal(encoded.sampleRate, 16_000)
    assert.ok(encoded.audioBase64.length > 20)
    const raw = Buffer.from(encoded.audioBase64, 'base64')
    assert.equal(raw.subarray(0, 4).toString('ascii'), 'RIFF')
  })

  it('floatToS16 clamps', () => {
    const s = floatToS16(new Float32Array([2, -2, 0]))
    assert.equal(s[0], 0x7fff)
    assert.equal(s[1], -0x8000)
    assert.equal(s[2], 0)
  })
})

describe('mic error classify', () => {
  it('detects permission denied', () => {
    const err = new Error('Permission denied')
    err.name = 'NotAllowedError'
    assert.equal(isMicPermissionDenied(err), true)
    assert.equal(isMicSourceBusy(err), false)
    const typed = new MicPermissionError('需允许使用麦克风', true)
    assert.equal(isMicPermissionError(typed), true)
    assert.equal(isMicPermissionDenied(typed), true)
    assert.equal(typed.canOpenSettings, true)
  })

  it('detects could not start audio source', () => {
    const named = new Error('Failed')
    named.name = 'NotReadableError'
    assert.equal(isMicSourceBusy(named), true)
    const chrome = new Error('Could not start audio source')
    assert.equal(isMicSourceBusy(chrome), true)
    assert.equal(isMicPermissionDenied(chrome), false)
  })
})
