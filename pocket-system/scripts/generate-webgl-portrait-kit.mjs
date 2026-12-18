#!/usr/bin/env node
/**
 * Pack painted scripts/portrait-src/{hero,ally,villain,merchant}.png into
 * src/lib/presets/webgl-shared/portraitKit.js — half-body dialogue portraits.
 * Qualities: low@96 short · medium@128 · high@192 (short side).
 */
import { deflateSync, inflateSync } from 'node:zlib'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC_DIR = join(ROOT, 'scripts/portrait-src')
const OUT = join(ROOT, 'src/lib/presets/webgl-shared/portraitKit.js')
const MAX_BYTES = 5 * 1024 * 1024
const IDS = readdirSync(SRC_DIR)
  .filter((f) => f.endsWith('.png'))
  .map((f) => f.slice(0, -4))
  .sort()
if (IDS.length < 20) {
  throw new Error(`portrait-src needs ≥20 painted adults, got ${IDS.length}: ${IDS.join(', ')}`)
}
const SIZES = {
  low: { short: 96, w: 96, h: 128 },
  medium: { short: 128, w: 128, h: 168 },
  high: { short: 192, w: 192, h: 252 },
}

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
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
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
function paeth(a, b, c) {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}
function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1)
    raw[row] = 4
    for (let i = 0; i < w * 4; i++) {
      const x = rgba[y * w * 4 + i]
      const a = i >= 4 ? rgba[y * w * 4 + i - 4] : 0
      const b = y > 0 ? rgba[(y - 1) * w * 4 + i] : 0
      const c = y > 0 && i >= 4 ? rgba[(y - 1) * w * 4 + i - 4] : 0
      raw[row + 1 + i] = (x - paeth(a, b, c)) & 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function decodePng(buf) {
  if (buf[0] !== 0x89 || buf.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error('not png')
  }
  const w = buf.readUInt32BE(16)
  const h = buf.readUInt32BE(20)
  const depth = buf[24]
  const ctype = buf[25]
  if (depth !== 8 || (ctype !== 2 && ctype !== 6)) {
    throw new Error(`unsupported png depth=${depth} ctype=${ctype}`)
  }
  const bpp = ctype === 6 ? 4 : 3
  let offset = 8
  const idats = []
  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset)
    const type = buf.toString('ascii', offset + 4, offset + 8)
    const data = buf.subarray(offset + 8, offset + 8 + len)
    if (type === 'IDAT') idats.push(data)
    if (type === 'IEND') break
    offset += 12 + len
  }
  const inflated = inflateSync(Buffer.concat(idats))
  const stride = w * bpp + 1
  const rgba = Buffer.alloc(w * h * 4)
  let prev = Buffer.alloc(w * bpp)
  for (let y = 0; y < h; y++) {
    const rowStart = y * stride
    const filter = inflated[rowStart]
    const raw = inflated.subarray(rowStart + 1, rowStart + stride)
    const out = Buffer.alloc(w * bpp)
    for (let i = 0; i < w * bpp; i++) {
      const x = raw[i]
      const a = i >= bpp ? out[i - bpp] : 0
      const b = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      let val = x
      if (filter === 1) val = (x + a) & 255
      else if (filter === 2) val = (x + b) & 255
      else if (filter === 3) val = (x + Math.floor((a + b) / 2)) & 255
      else if (filter === 4) val = (x + paeth(a, b, c)) & 255
      out[i] = val
    }
    for (let x = 0; x < w; x++) {
      const si = x * bpp
      const di = (y * w + x) * 4
      rgba[di] = out[si]
      rgba[di + 1] = out[si + 1]
      rgba[di + 2] = out[si + 2]
      rgba[di + 3] = bpp === 4 ? out[si + 3] : 255
    }
    prev = out
  }
  return { w, h, rgba }
}

function sample(src, sw, sh, x, y) {
  const xx = Math.min(sw - 1, Math.max(0, x))
  const yy = Math.min(sh - 1, Math.max(0, y))
  const x0 = Math.floor(xx)
  const y0 = Math.floor(yy)
  const x1 = Math.min(sw - 1, x0 + 1)
  const y1 = Math.min(sh - 1, y0 + 1)
  const fx = xx - x0
  const fy = yy - y0
  const out = [0, 0, 0, 0]
  const w00 = (1 - fx) * (1 - fy)
  const w10 = fx * (1 - fy)
  const w01 = (1 - fx) * fy
  const w11 = fx * fy
  for (const [ix, iy, wt] of [
    [x0, y0, w00],
    [x1, y0, w10],
    [x0, y1, w01],
    [x1, y1, w11],
  ]) {
    const i = (iy * sw + ix) * 4
    out[0] += src[i] * wt
    out[1] += src[i + 1] * wt
    out[2] += src[i + 2] * wt
    out[3] += src[i + 3] * wt
  }
  return out.map((n) => Math.round(n))
}

function resizeRgba(src, sw, sh, dw, dh) {
  if (sw === dw && sh === dh) return Buffer.from(src)
  const out = Buffer.alloc(dw * dh * 4)
  for (let y = 0; y < dh; y++) {
    const sy = ((y + 0.5) * sh) / dh - 0.5
    for (let x = 0; x < dw; x++) {
      const sx = ((x + 0.5) * sw) / dw - 0.5
      const [r, g, b, a] = sample(src, sw, sh, sx, sy)
      const i = (y * dw + x) * 4
      out[i] = r
      out[i + 1] = g
      out[i + 2] = b
      out[i + 3] = a
    }
  }
  return out
}

function toDataUrl(png) {
  return 'data:image/png;base64,' + png.toString('base64')
}

const URLS_BY_Q = { low: {}, medium: {}, high: {} }
for (const id of IDS) {
  const srcPath = join(SRC_DIR, `${id}.png`)
  const decoded = decodePng(readFileSync(srcPath))
  if (decoded.w < 192 || decoded.h < 252) {
    throw new Error(`${id}.png must be at least 192×252, got ${decoded.w}×${decoded.h}`)
  }
  for (const q of ['low', 'medium', 'high']) {
    const size = SIZES[q]
    const rgba = resizeRgba(decoded.rgba, decoded.w, decoded.h, size.w, size.h)
    URLS_BY_Q[q][id] = toDataUrl(encodePng(size.w, size.h, rgba))
  }
}

if (SIZES.medium.short < 128) {
  throw new Error('medium short side must be ≥128')
}
if (SIZES.high.short <= SIZES.medium.short) {
  throw new Error('high short side must exceed medium')
}

const body = `/**
 * Sepzok WebGL portrait kit — half-body dialogue portraits.
 * Generated by scripts/generate-webgl-portrait-kit.mjs from scripts/portrait-src.
 * Ids: hero · ally · villain · merchant
 * Qualities: low@96 · medium@128 · high@192 (short side). Default medium.
 */
;(function (global) {
  var QUALITIES = ['low', 'medium', 'high']
  var IDS = ${JSON.stringify(IDS)}
  var SIZES = ${JSON.stringify({
    low: { w: 96, h: 128, short: 96 },
    medium: { w: 128, h: 168, short: 128 },
    high: { w: 192, h: 252, short: 192 },
  })}
  var URLS_BY_Q = ${JSON.stringify(URLS_BY_Q)}

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error(
        'PocketWebGLPortrait: 未知 quality「' +
          quality +
          '」。可用：' +
          QUALITIES.join(' | '),
      )
    }
    return quality
  }

  function url(id, opts) {
    if (typeof id !== 'string' || !id) {
      throw new Error('PocketWebGLPortrait.url: id 必填')
    }
    var q = resolveQuality(opts && opts.quality)
    var u = URLS_BY_Q[q][id]
    if (!u) {
      throw new Error(
        'PocketWebGLPortrait: 未知 id「' + id + '」。可用：' + IDS.join(', '),
      )
    }
    return u
  }

  global.PocketWebGLPortrait = {
    version: 3,
    qualities: QUALITIES.slice(),
    ids: IDS.slice(),
    sizes: SIZES,
    url: url,
    list: function () {
      return IDS.slice()
    },
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`

writeFileSync(OUT, body, 'utf8')
const bytes = Buffer.byteLength(body)
console.log(`Wrote ${OUT} (${IDS.length} portraits × 3q, ~${Math.round(bytes / 1024)} KB)`)
if (bytes > MAX_BYTES) {
  console.error(`FAIL: portrait-kit ${bytes} exceeds ${MAX_BYTES}`)
  process.exit(1)
}
if (process.argv.includes('--dump')) {
  const dir = '/tmp/pocket-kit-preview'
  mkdirSync(dir, { recursive: true })
  for (const q of ['low', 'medium', 'high']) {
    for (const id of IDS) {
      const b64 = URLS_BY_Q[q][id].replace(/^data:image\/png;base64,/, '')
      writeFileSync(join(dir, `portrait-${id}-${q}.png`), Buffer.from(b64, 'base64'))
    }
  }
  console.log(`Dumped PNGs to ${dir}`)
}
