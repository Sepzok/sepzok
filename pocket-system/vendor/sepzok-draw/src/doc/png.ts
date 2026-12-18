/** Minimal PNG encode/decode for 8-bit RGBA. Encode uses uncompressed deflate. */

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10]

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function adler32(data: Uint8Array): number {
  let a = 1
  let b = 0
  for (let i = 0; i < data.length; i += 1) {
    a = (a + data[i]) % 65521
    b = (b + a) % 65521
  }
  return ((b << 16) | a) >>> 0
}

function u32(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const len = parts.reduce((s, p) => s + p.length, 0)
  const out = new Uint8Array(len)
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new Uint8Array(type.split('').map((ch) => ch.charCodeAt(0)))
  const body = concat(typeBytes, data)
  return concat(u32(data.length), body, u32(crc32(body)))
}

function deflateStore(data: Uint8Array): Uint8Array {
  const blocks: Uint8Array[] = []
  const max = 65535
  for (let i = 0; i < data.length; i += max) {
    const slice = data.subarray(i, Math.min(i + max, data.length))
    const last = i + max >= data.length ? 1 : 0
    const len = slice.length
    const nlen = (~len) & 0xffff
    blocks.push(
      concat(
        new Uint8Array([last, len & 255, (len >>> 8) & 255, nlen & 255, (nlen >>> 8) & 255]),
        slice,
      ),
    )
  }
  if (!blocks.length) blocks.push(new Uint8Array([1, 0, 0, 255, 255]))
  const raw = concat(...blocks)
  const cmfFlg = new Uint8Array([0x78, 0x01])
  return concat(cmfFlg, raw, u32(adler32(data)))
}

export function encodePngRgba(width: number, height: number, rgba: Uint8Array): Uint8Array {
  if (width < 1 || height < 1) throw new Error('画布尺寸无效')
  if (rgba.length !== width * height * 4) throw new Error('像素长度与尺寸不符')
  const raw = new Uint8Array((width * 4 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1)
    raw[row] = 0
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), row + 1)
  }
  const ihdr = concat(u32(width), u32(height), new Uint8Array([8, 6, 0, 0, 0]))
  return concat(
    new Uint8Array(PNG_SIG),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateStore(raw)),
    chunk('IEND', new Uint8Array()),
  )
}

export function pngSignatureOk(bytes: Uint8Array): boolean {
  return PNG_SIG.every((b, i) => bytes[i] === b)
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64')
  let bin = ''
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.includes(',') ? b64.slice(b64.indexOf(',') + 1) : b64
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(clean, 'base64'))
  const bin = atob(clean)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

export function pngDataUrl(bytes: Uint8Array): string {
  return `data:image/png;base64,${bytesToBase64(bytes)}`
}
