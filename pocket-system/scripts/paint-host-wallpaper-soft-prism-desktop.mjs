/**
 * Bake content/host-wallpapers/soft-prism-desktop.png (2560×1440 soft wash).
 * Phone default soft-prism ships as public/host-wallpapers/soft-prism.png
 * (see paint-host-wallpaper-soft-prism.mjs).
 *
 * Usage:
 *   node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
 *     scripts/paint-host-wallpaper-soft-prism-desktop.mjs
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  HOST_WALLPAPER_DESKTOP_HEIGHT,
  HOST_WALLPAPER_DESKTOP_WIDTH,
  paintSoftBloomRgba,
} from '../src/lib/hostWallpaperPaint.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outPath = join(root, 'content/host-wallpapers/soft-prism-desktop.png')

function crcTable() {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
}

const CRC = crcTable()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  const src = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength)
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1)
    raw[row] = 0
    src.copy(raw, row + 1, y * w * 4, (y + 1) * w * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const w = HOST_WALLPAPER_DESKTOP_WIDTH
const h = HOST_WALLPAPER_DESKTOP_HEIGHT
const png = encodePng(w, h, paintSoftBloomRgba(w, h))
writeFileSync(outPath, png)
console.log(`Wrote ${outPath} (${png.length} bytes, ${w}×${h})`)
