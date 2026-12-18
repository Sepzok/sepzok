function writeAscii(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
}

/** Canonical PCM s16le WAV (fmt immediately after RIFF/WAVE). */
export function encodeWavPcmS16le(
  samples: Int16Array,
  sampleRate: number,
): Uint8Array {
  const pcmBytes = samples.byteLength
  const out = new Uint8Array(44 + pcmBytes)
  const view = new DataView(out.buffer)
  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + pcmBytes, true)
  writeAscii(view, 8, 'WAVE')
  writeAscii(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeAscii(view, 36, 'data')
  view.setUint32(40, pcmBytes, true)
  out.set(new Uint8Array(samples.buffer, samples.byteOffset, pcmBytes), 44)
  return out
}

export function floatToS16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length)
  for (let i = 0; i < input.length; i++) {
    const x = Math.max(-1, Math.min(1, input[i] ?? 0))
    out[i] = x < 0 ? Math.round(x * 0x8000) : Math.round(x * 0x7fff)
  }
  return out
}
