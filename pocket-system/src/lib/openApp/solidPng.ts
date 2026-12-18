/** Sync solid-color square PNG as base64 (fflate; browser + Node). */
import { zlibSync } from 'fflate'

function crc32(buf: Uint8Array): number {
  let c = ~0
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function u32be(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])
}

function concat(parts: Uint8Array[]): Uint8Array {
  let len = 0
  for (const p of parts) len += p.length
  const out = new Uint8Array(len)
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const t = new TextEncoder().encode(type)
  const crcBuf = concat([t, data])
  return concat([u32be(data.length), t, data, u32be(crc32(crcBuf))])
}

function toBase64(bytes: Uint8Array): string {
  const nodeBuf = (globalThis as Record<string, unknown>)['Buffer'] as
    | { from: (b: Uint8Array) => { toString: (enc: string) => string } }
    | undefined
  if (nodeBuf) {
    return nodeBuf.from(bytes).toString('base64')
  }
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!)
  const btoaFn = (globalThis as Record<string, unknown>)['btoa'] as
    | ((value: string) => string)
    | undefined
  if (typeof btoaFn !== 'function') {
    throw new Error('base64 encoding unavailable')
  }
  return btoaFn(s)
}

export function solidPngBase64(
  size: number,
  rgb: [number, number, number] = [40, 120, 200],
): string {
  const [r, g, b] = rgb
  const raw = new Uint8Array((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4
      raw[i] = r
      raw[i + 1] = g
      raw[i + 2] = b
      raw[i + 3] = 255
    }
  }
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = new Uint8Array(13)
  ihdr.set(u32be(size), 0)
  ihdr.set(u32be(size), 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const idat = zlibSync(raw, { level: 6 })
  const png = concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', new Uint8Array(0)),
  ])
  return toBase64(png)
}

export function parseHexRgb(hex: string | undefined): [number, number, number] {
  if (!hex || typeof hex !== 'string') return [40, 120, 200]
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [40, 120, 200]
  const n = parseInt(m[1]!, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
