#!/usr/bin/env node
/**
 * Generate starterAssets.js (medium+low) or starterAssetsHi.js (--hi).
 * Self-authored procedural PNG data URLs (no third-party texture packs).
 * Relative ./tex.png is invalid in Sepzok srcdoc — assets ship as JS data URLs.
 *
 * Usage:
 *   node scripts/generate-webgl-starter-assets.mjs
 *   node scripts/generate-webgl-starter-assets.mjs --hi
 *   node scripts/generate-webgl-starter-assets-hi.mjs
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const HI_MODE = process.argv.includes('--hi')
const OUT = HI_MODE
  ? join(ROOT, 'src/lib/presets/webgl-shared/starterAssetsHi.js')
  : join(ROOT, 'src/lib/presets/webgl-shared/starterAssets.js')

const SKY_SIZE = 128
/** Critical albedo / normal resolution (acceptance bar / medium pack). */
const HI_SIZE = 256
/** High pack critical albedo resolution. */
const HI_PACK_SIZE = 512
/** Secondary albedo / proto — keep pack ≤ 1.8MB. */
const LO_SIZE = 128
/** Roughness maps compress better at small size. */
const ROUGH_SIZE = 64
/** Default for paint* helpers that are not critical. */
/** Secondary albedo / arena size; raised to ALBEDO_SIZE when packing textures-hi. */
let MAP_SIZE = LO_SIZE
let FX_SIZE = 64
let PROTO_SIZE = LO_SIZE
/**
 * Mutable size for critical albedo painters (medium=256, low=128, hi=512).
 * Non-critical paints keep MAP_SIZE / explicit args.
 */
let ALBEDO_SIZE = HI_SIZE

/** Critical albedo ids regenerated per quality (others alias medium in low pack). */
const CRITICAL_ALBEDO_IDS = [
  'ground.grass.albedo',
  'ground.dirt.albedo',
  'ground.sand.albedo',
  'ground.stone.albedo',
  'mat.brick.albedo',
  'mat.wood.albedo',
  'mat.metal.albedo',
  'mat.paint.albedo',
  'mat.roof.albedo',
  'mat.asphalt.albedo',
  'mat.snow.albedo',
  'mat.foliage.albedo',
  'mat.water.albedo',
]

/** Key normals included in textures-hi when size budget allows. */
const KEY_NORMAL_SPECS = [
  ['ground.grass.normal', 1.6, 10],
  ['mat.brick.normal', 2.5, 10],
  ['mat.wood.normal', 2.0, 8],
  ['mat.roof.normal', 2.2, 9],
  ['mat.asphalt.normal', 1.6, 11],
  ['mat.snow.normal', 1.2, 16],
]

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

/** Encode RGBA Uint8Array (w*h*4) → PNG Buffer */
function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1)
    raw[row] = 0
    rgba.copy(raw, row + 1, y * w * 4, (y + 1) * w * 4)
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

function rgbaBuf(w, h) {
  return Buffer.alloc(w * h * 4, 255)
}

function setPx(buf, w, x, y, r, g, b, a = 255) {
  const i = (y * w + x) * 4
  buf[i] = r | 0
  buf[i + 1] = g | 0
  buf[i + 2] = b | 0
  buf[i + 3] = a | 0
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function lerp3(c0, c1, t) {
  return [
    lerp(c0[0], c1[0], t),
    lerp(c0[1], c1[1], t),
    lerp(c0[2], c1[2], t),
  ]
}

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}

function smoothNoise(x, y) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = hash2(x0, y0)
  const b = hash2(x0 + 1, y0)
  const c = hash2(x0, y0 + 1)
  const d = hash2(x0 + 1, y0 + 1)
  return lerp(lerp(a, b, u), lerp(c, d, u), v)
}

function fbm(x, y, oct = 4) {
  let v = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < oct; i++) {
    v += smoothNoise(x * freq, y * freq) * amp
    amp *= 0.5
    freq *= 2
  }
  return v
}

function toDataUrl(png) {
  return 'data:image/png;base64,' + png.toString('base64')
}

/** Quantize RGB (keep alpha) for better PNG compression while preserving variance. */
function quantizeRgba(buf, levels = 48) {
  const step = 256 / levels
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = Math.min(255, Math.round(buf[i] / step) * step)
    buf[i + 1] = Math.min(255, Math.round(buf[i + 1] / step) * step)
    buf[i + 2] = Math.min(255, Math.round(buf[i + 2] / step) * step)
  }
  return buf
}

function encodeDataUrl(w, h, rgba, quantize = false) {
  if (quantize) quantizeRgba(rgba, 40)
  return toDataUrl(encodePng(w, h, rgba))
}

/** Cube face sky: face in px|nx|py|ny|pz|nz */
function paintSkyFace(face, preset) {
  const w = SKY_SIZE
  const h = SKY_SIZE
  const buf = rgbaBuf(w, h)
  const themes = {
    dusk: {
      zenith: [255, 140, 90],
      horizon: [255, 190, 140],
      ground: [40, 28, 48],
      sun: [255, 230, 180],
      sunDir: [0.55, 0.25, -0.75],
    },
    noon: {
      zenith: [90, 160, 255],
      horizon: [180, 210, 255],
      ground: [90, 110, 70],
      sun: [255, 250, 230],
      sunDir: [0.2, 0.85, 0.35],
    },
    court: {
      zenith: [8, 28, 42],
      horizon: [20, 70, 88],
      ground: [6, 18, 24],
      sun: [120, 230, 200],
      sunDir: [-0.4, 0.35, 0.7],
    },
  }
  const t = themes[preset]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w
      const v = (y + 0.5) / h
      // Map cube face UV → direction (OpenGL-ish)
      let dx = 0
      let dy = 0
      let dz = 0
      const uc = u * 2 - 1
      const vc = 1 - v * 2
      if (face === 'px') {
        dx = 1
        dy = vc
        dz = -uc
      } else if (face === 'nx') {
        dx = -1
        dy = vc
        dz = uc
      } else if (face === 'py') {
        dx = uc
        dy = 1
        dz = -vc
      } else if (face === 'ny') {
        dx = uc
        dy = -1
        dz = vc
      } else if (face === 'pz') {
        dx = uc
        dy = vc
        dz = 1
      } else {
        dx = -uc
        dy = vc
        dz = -1
      }
      const len = Math.hypot(dx, dy, dz) || 1
      dx /= len
      dy /= len
      dz /= len
      const elev = dy
      let col
      if (elev > 0.02) {
        const k = Math.min(1, elev * 1.2)
        col = lerp3(t.horizon, t.zenith, k)
        // soft clouds
        const cloud = fbm(dx * 2.2 + 3, dz * 2.2, 3)
        if (cloud > 0.62) {
          const c = (cloud - 0.62) / 0.38
          col = lerp3(col, [245, 245, 250], c * 0.35)
        }
      } else {
        const k = Math.min(1, (-elev + 0.02) * 1.4)
        col = lerp3(t.horizon, t.ground, k)
        const grit = fbm(dx * 4, dz * 4, 3) * 18
        col = [col[0] + grit, col[1] + grit * 0.8, col[2] + grit * 0.5]
      }
      // sun disk
      const sunDot = dx * t.sunDir[0] + dy * t.sunDir[1] + dz * t.sunDir[2]
      if (sunDot > 0.985) {
        const s = (sunDot - 0.985) / 0.015
        col = lerp3(col, t.sun, Math.min(1, s * s))
      } else if (sunDot > 0.92) {
        const s = (sunDot - 0.92) / 0.065
        col = lerp3(col, t.sun, s * 0.25)
      }
      setPx(
        buf,
        w,
        x,
        y,
        Math.max(0, Math.min(255, col[0])),
        Math.max(0, Math.min(255, col[1])),
        Math.max(0, Math.min(255, col[2])),
      )
    }
  }
  return encodeDataUrl(w, h, buf, false)
}

function paintAlbedoPaint() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 28, y / 28, 3)
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y) / 8
      const ao = Math.min(1, edge)
      const base = lerp3([30, 80, 180], [70, 140, 230], n)
      const r = base[0] * (0.85 + 0.15 * ao)
      const g = base[1] * (0.85 + 0.15 * ao)
      const b = base[2] * (0.85 + 0.15 * ao)
      // micro speckles
      const speck = hash2(x * 0.7, y * 0.9) > 0.97 ? 28 : 0
      setPx(buf, w, x, y, r + speck, g + speck, b + speck * 0.5)
    }
  }
  return encodeDataUrl(w, h, buf, true)
}

function paintAlbedoMetal() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const brush = fbm(x / 6, y / 90, 3)
      const v = 150 + brush * 70
      const stripe = Math.sin(x * 0.35) * 8
      setPx(buf, w, x, y, v + stripe, v + 2, v + 6)
    }
  }
  return encodeDataUrl(w, h, buf, true)
}

function paintAlbedoCandy() {
  const w = MAP_SIZE
  const h = MAP_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 40, y / 40, 3)
      const g = lerp3([190, 40, 70], [255, 120, 150], n)
      const shine = Math.pow(Math.max(0, 1 - Math.hypot(x - w * 0.3, y - h * 0.25) / (w * 0.5)), 2)
      setPx(
        buf,
        w,
        x,
        y,
        g[0] + shine * 40,
        g[1] + shine * 40,
        g[2] + shine * 30,
      )
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintRoughness(base, variance, grainScale) {
  const w = ROUGH_SIZE
  const h = ROUGH_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / grainScale, y / grainScale, 2)
      const v = Math.max(0, Math.min(255, base + (n - 0.5) * variance))
      setPx(buf, w, x, y, v, v, v)
    }
  }
  return encodeDataUrl(w, h, buf, true)
}

function paintNormal(strength, scale, size = HI_SIZE) {
  const w = size
  const h = size
  const height = new Float32Array(w * h)
  const oct = size >= HI_SIZE ? 3 : 2
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      height[y * w + x] = fbm(x / scale, y / scale, oct)
    }
  }
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = height[y * w + ((x - 1 + w) % w)]
      const hR = height[y * w + ((x + 1) % w)]
      const hD = height[((y - 1 + h) % h) * w + x]
      const hU = height[((y + 1) % h) * w + x]
      let nx = (hL - hR) * strength
      let ny = (hD - hU) * strength
      let nz = 1
      const len = Math.hypot(nx, ny, nz) || 1
      nx /= len
      ny /= len
      nz /= len
      setPx(buf, w, x, y, (nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255)
    }
  }
  return encodeDataUrl(w, h, buf, size >= HI_SIZE)
}

function paintRoofAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const row = Math.floor(y / 10)
      const wave = Math.sin((x + row * 3) * 0.35) * 10
      const n = fbm(x / 20, y / 14, 4)
      const seam = y % 10 < 1
      if (seam) setPx(buf, w, x, y, 70 + n * 15, 45 + n * 10, 40)
      else setPx(buf, w, x, y, 140 + n * 40 + wave, 55 + n * 20, 45 + n * 15)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintAsphaltAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 18, y / 18, 5)
      const grit = hash2(x * 1.1, y * 0.9) * 22
      const crack = hash2(x * 0.2, y * 0.2) > 0.994 ? -28 : 0
      const v = 45 + n * 35 + grit + crack
      setPx(buf, w, x, y, v, v - 2, v - 4)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintSnowAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 26, y / 26, 4)
      const spark = hash2(x, y) > 0.985 ? 30 : 0
      const v = 220 + n * 25 + spark
      setPx(buf, w, x, y, v, v + 2, v + 4)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintStoneAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 22, y / 22, 5)
      const tile = ((Math.floor(x / 32) + Math.floor(y / 32)) % 2) * 10
      const v = 55 + n * 50 + tile
      setPx(buf, w, x, y, v + 8, v + 6, v)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintArenaAlbedo() {
  const w = MAP_SIZE
  const h = MAP_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 30, y / 30, 3)
      let r = 10 + n * 20
      let g = 28 + n * 30
      let b = 36 + n * 28
      const grid = x % 16 === 0 || y % 16 === 0
      if (grid) {
        r = 40
        g = 120
        b = 110
      }
      setPx(buf, w, x, y, r, g, b)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintGrassAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 18, y / 18, 4)
      const blade = hash2(x * 0.9, y * 1.7)
      const g = 70 + n * 90 + blade * 25
      setPx(buf, w, x, y, 30 + n * 20, g, 28 + n * 15)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintDirtAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 16, y / 16, 5)
      const pebble = hash2(x, y) > 0.96 ? 40 : 0
      setPx(buf, w, x, y, 90 + n * 50 + pebble, 60 + n * 30, 35 + n * 20)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintSandAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 24, y / 40, 3)
      const ripple = Math.sin(x * 0.2 + n * 4) * 8
      setPx(buf, w, x, y, 210 + n * 30 + ripple, 180 + n * 25, 120 + n * 20)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintBrickAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  const bw = 28
  const bh = 14
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const row = Math.floor(y / bh)
      const off = (row % 2) * (bw / 2)
      const lx = (x + off) % bw
      const ly = y % bh
      const mortar = lx < 2 || ly < 2
      const n = fbm(x / 20, y / 20, 3)
      if (mortar) {
        setPx(buf, w, x, y, 160 + n * 20, 150 + n * 15, 140)
      } else {
        setPx(buf, w, x, y, 140 + n * 50, 55 + n * 25, 40 + n * 15)
      }
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintWoodAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const grain = fbm(x / 70, y / 8, 4)
      const ring = Math.sin(y * 0.08 + grain * 3) * 12
      setPx(buf, w, x, y, 120 + grain * 50 + ring, 75 + grain * 30, 35 + grain * 15)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintConcreteAlbedo() {
  const w = MAP_SIZE
  const h = MAP_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 20, y / 20, 5)
      const crack = hash2(x * 0.3, y * 0.3) > 0.992 ? -35 : 0
      const v = 130 + n * 40 + crack
      setPx(buf, w, x, y, v, v - 2, v - 4)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintTileAlbedo() {
  const w = MAP_SIZE
  const h = MAP_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const grout = x % 32 < 2 || y % 32 < 2
      const n = fbm(x / 28, y / 28, 3)
      if (grout) setPx(buf, w, x, y, 90, 90, 95)
      else setPx(buf, w, x, y, 200 + n * 30, 205 + n * 25, 210 + n * 20)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintBarkAlbedo() {
  const w = MAP_SIZE
  const h = MAP_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 10, y / 28, 4)
      const ridge = Math.abs(Math.sin(x * 0.4 + n * 2)) * 30
      setPx(buf, w, x, y, 70 + n * 40 + ridge, 45 + n * 25, 25 + n * 15)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintFoliageAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  const cx = w / 2
  const cy = h / 2
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - cx) / cx
      const dy = (y - cy) / cy
      const r = Math.hypot(dx * 1.1, dy)
      const n = fbm(x / 16, y / 16, 3)
      const leaf = r < 0.85 - n * 0.15
      if (!leaf) {
        setPx(buf, w, x, y, 0, 0, 0, 0)
      } else {
        setPx(buf, w, x, y, 40 + n * 30, 120 + n * 80, 40 + n * 20, 255)
      }
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintWaterAlbedo() {
  const w = ALBEDO_SIZE
  const h = ALBEDO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 20, y / 20, 3)
      setPx(buf, w, x, y, 20 + n * 30, 90 + n * 50, 140 + n * 60, 200)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintParticleSoft() {
  const w = FX_SIZE
  const h = 64
  const buf = rgbaBuf(w, h)
  const cx = (w - 1) / 2
  const cy = (h - 1) / 2
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - cx, y - cy) / (w * 0.5)
      const a = Math.max(0, 1 - d)
      const v = Math.pow(a, 1.6) * 255
      setPx(buf, w, x, y, 255, 255, 255, v)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintFlare() {
  const w = FX_SIZE
  const h = 64
  const buf = rgbaBuf(w, h)
  const cx = (w - 1) / 2
  const cy = (h - 1) / 2
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - cx, y - cy) / (w * 0.5)
      const a = Math.max(0, 1 - d)
      const core = Math.pow(a, 3)
      setPx(buf, w, x, y, 255, 240, 200, (core * 255) | 0)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintNoise() {
  const w = PROTO_SIZE
  const h = LO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = fbm(x / 12, y / 12, 5) * 255
      setPx(buf, w, x, y, v, v, v)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintChecker() {
  const w = PROTO_SIZE
  const h = LO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = ((x >> 4) + (y >> 4)) % 2
      const v = c ? 220 : 40
      setPx(buf, w, x, y, v, v, c ? 230 : 50)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function paintProtoGrid() {
  const w = PROTO_SIZE
  const h = LO_SIZE
  const buf = rgbaBuf(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const line = x % 16 === 0 || y % 16 === 0 || x === w - 1 || y === h - 1
      if (line) setPx(buf, w, x, y, 80, 200, 255)
      else setPx(buf, w, x, y, 20, 28, 40)
    }
  }
  return encodeDataUrl(w, h, buf, w >= HI_SIZE)
}

function addPbr(
  urls,
  prefix,
  albedoFn,
  roughBase,
  roughVar,
  roughScale,
  normalStrength,
  normalScale,
  opts,
) {
  const hi = !opts || opts.hi !== false
  urls[`${prefix}.albedo`] = albedoFn()
  urls[`${prefix}.roughness`] = paintRoughness(roughBase, roughVar, roughScale)
  if (normalStrength != null) {
    urls[`${prefix}.normal`] = paintNormal(
      normalStrength,
      normalScale,
      hi ? ALBEDO_SIZE : LO_SIZE,
    )
  }
}

/** Full id table used by textures-core (medium) and textures-hi (high @512). */
function buildFullUrlTable() {
  const urls = {}

  for (const preset of PRESETS) {
    for (const face of FACES) {
      urls[`sky.${preset}.${face}`] = paintSkyFace(face, preset)
    }
  }

  addPbr(urls, 'mat.paint', paintAlbedoPaint, 210, 40, 18, 1.8, 14)
  addPbr(urls, 'mat.metal', paintAlbedoMetal, 70, 50, 10, 2.4, 8)
  urls['mat.candy.albedo'] = paintAlbedoCandy()
  urls['mat.candy.roughness'] = paintRoughness(40, 30, 22)

  addPbr(urls, 'ground.stone', paintStoneAlbedo, 200, 45, 16, 2.0, 12)
  urls['ground.arena.albedo'] = paintArenaAlbedo()
  urls['ground.arena.roughness'] = paintRoughness(220, 25, 20)
  addPbr(urls, 'ground.grass', paintGrassAlbedo, 230, 30, 14, 1.6, 10)
  addPbr(urls, 'ground.dirt', paintDirtAlbedo, 210, 40, 12, 2.2, 9)
  addPbr(urls, 'ground.sand', paintSandAlbedo, 180, 35, 16, 1.4, 14)

  addPbr(urls, 'mat.brick', paintBrickAlbedo, 190, 40, 12, 2.5, 10)
  addPbr(urls, 'mat.wood', paintWoodAlbedo, 160, 45, 10, 2.0, 8)
  urls['mat.concrete.albedo'] = paintConcreteAlbedo()
  urls['mat.concrete.roughness'] = paintRoughness(200, 35, 14)
  urls['mat.tile.albedo'] = paintTileAlbedo()
  urls['mat.tile.roughness'] = paintRoughness(120, 40, 18)
  addPbr(urls, 'mat.roof', paintRoofAlbedo, 170, 40, 12, 2.2, 9)
  addPbr(urls, 'mat.asphalt', paintAsphaltAlbedo, 90, 35, 14, 1.6, 11)
  addPbr(urls, 'mat.snow', paintSnowAlbedo, 40, 25, 18, 1.2, 16)

  addPbr(urls, 'mat.bark', paintBarkAlbedo, 200, 40, 10, 2.6, 7, { hi: false })
  urls['mat.foliage.albedo'] = paintFoliageAlbedo()
  urls['mat.water.albedo'] = paintWaterAlbedo()
  urls['mat.water.normal'] = paintNormal(3.2, 18, ALBEDO_SIZE)
  urls['mat.water.roughness'] = paintRoughness(30, 20, 22)

  urls['fx.particle.soft'] = paintParticleSoft()
  urls['fx.flare'] = paintFlare()
  urls['fx.noise'] = paintNoise()
  urls['proto.checker'] = paintChecker()
  urls['proto.grid'] = paintProtoGrid()

  return urls
}

const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz']
const PRESETS = ['dusk', 'noon', 'court']

function paintCriticalAlbedo(id) {
  switch (id) {
    case 'mat.paint.albedo':
      return paintAlbedoPaint()
    case 'mat.metal.albedo':
      return paintAlbedoMetal()
    case 'ground.stone.albedo':
      return paintStoneAlbedo()
    case 'ground.grass.albedo':
      return paintGrassAlbedo()
    case 'ground.dirt.albedo':
      return paintDirtAlbedo()
    case 'ground.sand.albedo':
      return paintSandAlbedo()
    case 'mat.brick.albedo':
      return paintBrickAlbedo()
    case 'mat.wood.albedo':
      return paintWoodAlbedo()
    case 'mat.roof.albedo':
      return paintRoofAlbedo()
    case 'mat.asphalt.albedo':
      return paintAsphaltAlbedo()
    case 'mat.snow.albedo':
      return paintSnowAlbedo()
    case 'mat.foliage.albedo':
      return paintFoliageAlbedo()
    case 'mat.water.albedo':
      return paintWaterAlbedo()
    default:
      throw new Error(`unknown critical albedo ${id}`)
  }
}

function buildCriticalAlbedoTable(size) {
  ALBEDO_SIZE = size
  const table = {}
  for (const id of CRITICAL_ALBEDO_IDS) {
    table[id] = paintCriticalAlbedo(id)
  }
  ALBEDO_SIZE = HI_SIZE
  return table
}

function writeCorePack() {
  ALBEDO_SIZE = HI_SIZE
  MAP_SIZE = LO_SIZE
  FX_SIZE = 64
  PROTO_SIZE = LO_SIZE
  const urls = buildFullUrlTable()

  // Full low table @128 for every id — no medium alias.
  ALBEDO_SIZE = LO_SIZE
  MAP_SIZE = LO_SIZE
  FX_SIZE = 64
  PROTO_SIZE = LO_SIZE
  const urlsLow = buildFullUrlTable()

  const ids = Object.keys(urls).sort()
  const lowIds = Object.keys(urlsLow).sort()
  if (ids.join('\0') !== lowIds.join('\0')) {
    throw new Error('textures-core low/medium id sets diverge')
  }
  const groups = {
    sky: ids.filter((id) => id.startsWith('sky.')),
    terrain: ids.filter((id) => id.startsWith('ground.')),
    material: ids.filter((id) => id.startsWith('mat.')),
    fx: ids.filter((id) => id.startsWith('fx.')),
    proto: ids.filter((id) => id.startsWith('proto.')),
  }
  const entries = ids
    .map((id) => `    ${JSON.stringify(id)}: ${JSON.stringify(urls[id])}`)
    .join(',\n')
  const lowEntries = ids
    .map((id) => `    ${JSON.stringify(id)}: ${JSON.stringify(urlsLow[id])}`)
    .join(',\n')
  const groupEntries = Object.keys(groups)
    .map(
      (g) =>
        `    ${JSON.stringify(g)}: ${JSON.stringify(groups[g])}`,
    )
    .join(',\n')

  const body = `/**
 * Sepzok WebGL starter / common game assets — data URL pack for srcdoc sandboxes.
 * Generated by scripts/generate-webgl-starter-assets.mjs — do not hand-edit URLs.
 * Qualities: low | medium | high. Default medium.
 * URLS = medium (@256). URLS_LOW = full distinct low (@128) for every id — no alias.
 * high → PocketWebGLAssetsHi via ensure_asset_module({ id: "textures-hi" }).
 * Relative ./tex.png is invalid in preview; use PocketWebGLAssets.url(id).
 * Groups: sky · terrain · material · fx · proto
 */
;(function (global) {
  var QUALITIES = ['low', 'medium', 'high']
  var URLS = {
${entries}
  }
  var URLS_LOW = {
${lowEntries}
  }
  var GROUPS = {
${groupEntries}
  }
  var IDS = Object.keys(URLS).sort()

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error('PocketWebGLAssets: 未知 quality「' + quality + '」。可用：' + QUALITIES.join(' | '))
    }
    return quality
  }

  function url(id, opts) {
    if (typeof id !== 'string' || !id) {
      throw new Error('PocketWebGLAssets.url: id 必填')
    }
    var q = resolveQuality(opts && opts.quality)
    if (q === 'high') {
      if (typeof PocketWebGLAssetsHi === 'undefined' || typeof PocketWebGLAssetsHi.url !== 'function') {
        throw new Error(
          '需 ensure_asset_module({ id: "textures-hi" })，并在 index.html 于 main.js 前引入 lib/starterAssetsHi.js',
        )
      }
      return PocketWebGLAssetsHi.url(id)
    }
    var u = q === 'low' ? URLS_LOW[id] : URLS[id]
    if (!u) {
      throw new Error(
        'PocketWebGLAssets: 未知资产 id「' +
          id +
          '」。可用：' +
          IDS.slice(0, 8).join(', ') +
          '…（共 ' +
          IDS.length +
          '）；或 listGroup(\\"terrain\\") 等',
      )
    }
    return u
  }

  function listGroup(name) {
    var g = GROUPS[name]
    if (!g) {
      throw new Error(
        'PocketWebGLAssets.listGroup: 未知分组「' +
          name +
          '」。可用：' +
          Object.keys(GROUPS).join(', '),
      )
    }
    return g.slice()
  }

  global.PocketWebGLAssets = {
    version: 3,
    qualities: QUALITIES.slice(),
    ids: IDS.slice(),
    groups: GROUPS,
    url: url,
    list: function () {
      return IDS.slice()
    },
    listGroup: listGroup,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`

  writeFileSync(OUT, body, 'utf8')
  const bytes = Buffer.byteLength(body)
  const kb = Math.round(bytes / 1024)
  console.log(`Wrote ${OUT} (${ids.length} assets + URLS_LOW, ~${kb} KB)`)
  console.log(
    'groups',
    Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])),
  )
  const HARD_CAP = Math.floor(4 * 1024 * 1024)
  if (bytes > HARD_CAP) {
    console.error(
      `FAIL: textures-core ${bytes} bytes exceeds hard cap ${HARD_CAP} (4MB)`,
    )
    process.exit(1)
  }
}

function writeHiPack() {
  // Full id parity with textures-core; albedos/normals @512. No id dropping.
  ALBEDO_SIZE = HI_PACK_SIZE
  MAP_SIZE = HI_PACK_SIZE
  FX_SIZE = 128
  PROTO_SIZE = 256
  // Same id set as textures-core (including bark without normal).
  const urls = buildFullUrlTable()

  const ids = Object.keys(urls).sort()
  const entries = ids
    .map((id) => `    ${JSON.stringify(id)}: ${JSON.stringify(urls[id])}`)
    .join(',\n')
  const body = emitHiBody(entries, ids)
  const bytes = Buffer.byteLength(body)
  const HARD_CAP = Math.floor(8 * 1024 * 1024)

  writeFileSync(OUT, body, 'utf8')
  console.log(`Wrote ${OUT} (${ids.length} hi assets, ~${Math.round(bytes / 1024)} KB)`)
  if (bytes > HARD_CAP) {
    console.error(
      `FAIL: textures-hi ${bytes} bytes exceeds hard cap ${HARD_CAP} (8MB)`,
    )
    process.exit(1)
  }
}

function emitHiBody(entries, ids) {
  return `/**
 * Sepzok WebGL starter high pack — full id parity with textures-core @512.
 * Generated by scripts/generate-webgl-starter-assets-hi.mjs — do not hand-edit URLs.
 * qualities: ['high']. Load via ensure_asset_module({ id: "textures-hi" }).
 */
;(function (global) {
  var QUALITIES = ['high']
  var URLS = {
${entries}
  }
  var IDS = ${JSON.stringify(ids)}

  function url(id) {
    if (typeof id !== 'string' || !id) {
      throw new Error('PocketWebGLAssetsHi.url: id 必填')
    }
    var u = URLS[id]
    if (!u) {
      throw new Error(
        'PocketWebGLAssetsHi: 未知资产 id「' +
          id +
          '」。可用：' +
          IDS.slice(0, 8).join(', ') +
          '…（共 ' +
          IDS.length +
          '）',
      )
    }
    return u
  }

  global.PocketWebGLAssetsHi = {
    version: 1,
    qualities: QUALITIES.slice(),
    ids: IDS.slice(),
    url: url,
    list: function () {
      return IDS.slice()
    },
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`
}

if (HI_MODE) writeHiPack()
else writeCorePack()

