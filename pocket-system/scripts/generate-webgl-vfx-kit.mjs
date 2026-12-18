#!/usr/bin/env node
/**
 * Generate src/lib/presets/webgl-shared/vfxKit.js — VFX textures + spawnBurst.
 * Qualities: low(64) | medium(128) | high(256)
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'src/lib/presets/webgl-shared/vfxKit.js')
const SIZES = { low: 64, medium: 128, high: 256 }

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
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
function rgbaBuf(w, h) {
  return Buffer.alloc(w * h * 4, 0)
}
function setPx(buf, w, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= w || y >= w) return
  const i = (y * w + x) * 4
  buf[i] = r | 0
  buf[i + 1] = g | 0
  buf[i + 2] = b | 0
  buf[i + 3] = a | 0
}
function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}
function fbm(x, y) {
  return (
    hash2(x, y) * 0.5 +
    hash2(x * 2.1, y * 1.9) * 0.28 +
    hash2(x * 4.3, y * 3.7) * 0.22
  )
}
function toDataUrl(png) {
  return 'data:image/png;base64,' + png.toString('base64')
}

function buildUrls(SIZE) {
  function radial(paint) {
    const w = SIZE
    const h = SIZE
    const buf = rgbaBuf(w, h)
    const cx = (w - 1) / 2
    const cy = (h - 1) / 2
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / cx
        const dy = (y - cy) / cy
        const d = Math.hypot(dx, dy)
        const ang = Math.atan2(dy, dx)
        paint(buf, w, x, y, d, ang)
      }
    }
    return toDataUrl(encodePng(w, h, buf))
  }
  return {
    'vfx.muzzle': radial((buf, w, x, y, d, ang) => {
      if (d > 1.05) return
      const core = Math.pow(Math.max(0, 1 - d / 0.28), 1.6)
      const corona = Math.pow(Math.max(0, 1 - d), 2.4)
      const lobe = Math.pow(Math.max(0, Math.cos(ang * 6)), 10) * Math.pow(Math.max(0, 1 - d), 1.8)
      const a = Math.min(255, (core * 255 + corona * 140 + lobe * 200) | 0)
      if (a < 3) return
      const hot = core * 0.85 + lobe * 0.4
      setPx(buf, w, x, y, 255, 236 - d * 70, 90 + hot * 80, a)
    }),
    'vfx.ring': radial((buf, w, x, y, d) => {
      const band = Math.abs(d - 0.68)
      if (band > 0.22) return
      const n = fbm(x * 0.08, y * 0.08) * 0.18
      const edge = 1 - band / 0.22
      const inner = Math.pow(Math.max(0, 1 - Math.abs(d - 0.62) / 0.1), 2) * 0.55
      const a = Math.min(255, ((edge * 0.85 + inner + n) * 230) | 0)
      setPx(buf, w, x, y, 110, 210 + edge * 35, 255, a)
    }),
    'vfx.trail': (() => {
      const w = SIZE
      const h = SIZE
      const buf = rgbaBuf(w, h)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const u = x / w
          const v = Math.abs(y / h - 0.5) * 2
          const core = Math.pow(1 - Math.min(1, v / 0.22), 2.2)
          const glow = Math.pow(1 - Math.min(1, v), 1.6)
          const fade = Math.pow(1 - u, 1.15)
          const n = fbm(x * 0.11, y * 0.18) * 0.2
          const a = Math.min(255, fade * (core * 220 + glow * 90 + n * 40))
          if (a < 3) continue
          setPx(buf, w, x, y, 170 + core * 70, 230, 255, a)
        }
      }
      return toDataUrl(encodePng(w, h, buf))
    })(),
    'vfx.spark': radial((buf, w, x, y, d, ang) => {
      const spike4 = Math.pow(Math.max(0, Math.cos(ang * 4)), 12)
      const spike8 = Math.pow(Math.max(0, Math.cos(ang * 8 + 0.4)), 16) * 0.55
      const core = Math.pow(Math.max(0, 1 - d / 0.18), 2)
      const a = (spike4 * 0.85 + spike8 + core) * Math.pow(1 - Math.min(1, d), 1.35) * 255
      if (a < 4) return
      setPx(buf, w, x, y, 255, 244, 150 + core * 60, a)
    }),
    'vfx.smoke': radial((buf, w, x, y, d) => {
      if (d > 1.05) return
      const n = fbm(x * 0.07, y * 0.07)
      const blob = Math.pow(Math.max(0, 1 - (d + (n - 0.5) * 0.35)), 1.15)
      const a = blob * (0.42 + n * 0.38) * 200
      if (a < 3) return
      const g = 150 + n * 28
      setPx(buf, w, x, y, g, g + 4, g + 8, a)
    }),
    'vfx.aoe': radial((buf, w, x, y, d, ang) => {
      if (d > 1.02) return
      const hex = Math.abs(Math.cos(ang * 3)) * 0.04
      const ring = Math.pow(Math.max(0, 1 - Math.abs(d - 0.78 - hex) / 0.07), 1.8)
      const fill = d < 0.74 ? Math.pow(1 - d / 0.74, 0.65) * 0.32 : 0
      const n = fbm(x * 0.09, y * 0.09) * 0.12
      const a = Math.min(255, (ring * 240 + (fill + n) * 200) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 255, 70 + ring * 50, 48, a)
    }),
    'vfx.burst': radial((buf, w, x, y, d, ang) => {
      if (d > 1.05) return
      const rays = Math.pow(Math.max(0, Math.cos(ang * 5 + 0.2)), 8)
      const core = Math.pow(Math.max(0, 1 - d / 0.2), 2)
      const halo = Math.pow(Math.max(0, 1 - d), 1.4) * rays
      const a = Math.min(255, (core * 255 + halo * 180) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 255, 180 + core * 60, 80 + rays * 40, a)
    }),
    'vfx.heal': radial((buf, w, x, y, d, ang) => {
      if (d > 1) return
      const cross =
        Math.pow(Math.max(0, 1 - Math.abs(Math.cos(ang)) * d / 0.85), 3) *
        Math.pow(Math.max(0, 1 - Math.abs(Math.sin(ang)) * d / 0.85), 3)
      const core = Math.pow(Math.max(0, 1 - d / 0.25), 2)
      const a = Math.min(255, (cross * 180 + core * 200) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 90 + core * 80, 240, 140 + cross * 40, a)
    }),
    'vfx.poison': radial((buf, w, x, y, d) => {
      if (d > 1.05) return
      const n = fbm(x * 0.12, y * 0.12)
      const blob = Math.pow(Math.max(0, 1 - (d + (n - 0.5) * 0.4)), 1.3)
      const drip = Math.pow(Math.max(0, 1 - Math.abs(d - 0.55 - n * 0.15) / 0.12), 2)
      const a = Math.min(255, (blob * 160 + drip * 120) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 80 + n * 40, 200 + blob * 40, 60, a)
    }),
    'vfx.ice': radial((buf, w, x, y, d, ang) => {
      if (d > 1.02) return
      const crystal = Math.pow(Math.max(0, Math.cos(ang * 6)), 6) * Math.pow(Math.max(0, 1 - d), 1.6)
      const frost = Math.pow(Math.max(0, 1 - d), 2.2)
      const n = fbm(x * 0.15, y * 0.15) * 0.15
      const a = Math.min(255, (crystal * 200 + frost * 120 + n * 80) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 180 + frost * 60, 230 + crystal * 20, 255, a)
    }),
    'vfx.fire': radial((buf, w, x, y, d, ang) => {
      if (d > 1.05) return
      const tongue = Math.pow(Math.max(0, Math.sin(ang * 3 + d * 8)), 2) * Math.pow(Math.max(0, 1 - d), 1.2)
      const core = Math.pow(Math.max(0, 1 - d / 0.3), 1.8)
      const a = Math.min(255, (tongue * 180 + core * 240) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 255, 120 + core * 100 + tongue * 40, 40 + core * 30, a)
    }),
    'vfx.shock': radial((buf, w, x, y, d, ang) => {
      const zig = Math.abs(Math.sin(ang * 7 + d * 12)) * Math.pow(Math.max(0, 1 - d), 1.5)
      const bolt = Math.pow(Math.max(0, 1 - Math.abs(d - 0.35 - zig * 0.2) / 0.08), 2)
      const a = Math.min(255, bolt * 255)
      if (a < 4) return
      setPx(buf, w, x, y, 180 + bolt * 70, 220 + bolt * 30, 255, a)
    }),
    'vfx.shield': radial((buf, w, x, y, d, ang) => {
      if (d > 1) return
      const hex = Math.abs(Math.cos(ang * 3)) * 0.06
      const shell = Math.pow(Math.max(0, 1 - Math.abs(d - 0.72 - hex) / 0.1), 2)
      const inner = d < 0.65 ? Math.pow(1 - d / 0.65, 0.8) * 0.25 : 0
      const a = Math.min(255, (shell * 220 + inner * 160) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 80 + shell * 60, 160 + inner * 80, 255, a)
    }),
    'vfx.impact': radial((buf, w, x, y, d, ang) => {
      if (d > 1.05) return
      const crack = Math.pow(Math.max(0, Math.cos(ang * 8)), 14) * Math.pow(Math.max(0, 1 - d / 0.5), 2)
      const shock = Math.pow(Math.max(0, 1 - Math.abs(d - 0.4) / 0.25), 3)
      const a = Math.min(255, (crack * 220 + shock * 180) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 255, 200 + crack * 40, 120 + shock * 60, a)
    }),
    'vfx.dust': radial((buf, w, x, y, d) => {
      if (d > 1.1) return
      const n = fbm(x * 0.09 + d, y * 0.11)
      const puff = Math.pow(Math.max(0, 1 - (d + (n - 0.5) * 0.5)), 1.4)
      const a = puff * (0.35 + n * 0.4) * 180
      if (a < 3) return
      setPx(buf, w, x, y, 180 + n * 30, 160 + n * 20, 120, a)
    }),
    'vfx.blood': radial((buf, w, x, y, d, ang) => {
      if (d > 1.05) return
      const splat = Math.pow(Math.max(0, Math.cos(ang * 5 + 0.5)), 6) * Math.pow(Math.max(0, 1 - d), 1.8)
      const pool = Math.pow(Math.max(0, 1 - d / 0.45), 2.5)
      const a = Math.min(255, (splat * 200 + pool * 160) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 180 + pool * 40, 30 + splat * 20, 40, a)
    }),
    'vfx.magic': radial((buf, w, x, y, d, ang) => {
      if (d > 1.02) return
      const rune = Math.pow(Math.max(0, Math.cos(ang * 4 + d * 6)), 8)
      const swirl = Math.pow(Math.max(0, 1 - d), 1.5) * (0.5 + 0.5 * Math.sin(ang * 3 + d * 10))
      const a = Math.min(255, (rune * 200 + swirl * 140) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 160 + rune * 80, 80 + swirl * 100, 255, a)
    }),
    'vfx.portal': radial((buf, w, x, y, d, ang) => {
      if (d > 1.05 || d < 0.15) return
      const spiral = 0.5 + 0.5 * Math.sin(ang * 5 + d * 14 + fbm(x * 0.05, y * 0.05) * 3)
      const band = Math.pow(Math.max(0, 1 - Math.abs(d - 0.55) / 0.35), 1.2) * spiral
      const a = Math.min(255, band * 230)
      if (a < 3) return
      setPx(buf, w, x, y, 100 + band * 80, 60 + spiral * 40, 220 + band * 30, a)
    }),
    'vfx.laser': (() => {
      const w = SIZE
      const h = SIZE
      const buf = rgbaBuf(w, h)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const u = x / w
          const v = Math.abs(y / h - 0.5) * 2
          const core = Math.pow(1 - Math.min(1, v / 0.08), 3)
          const beam = Math.pow(1 - Math.min(1, v / 0.35), 1.8) * Math.pow(u, 0.3)
          const a = Math.min(255, (core * 255 + beam * 120) | 0)
          if (a < 3) continue
          setPx(buf, w, x, y, 255, 80 + core * 100, 180 + beam * 60, a)
        }
      }
      return toDataUrl(encodePng(w, h, buf))
    })(),
    'vfx.wave': radial((buf, w, x, y, d, ang) => {
      const ripple = Math.pow(Math.max(0, 1 - Math.abs(d - 0.5 - Math.sin(ang * 2) * 0.05) / 0.06), 2)
      const fade = Math.pow(Math.max(0, 1 - d), 1.2)
      const a = Math.min(255, ripple * fade * 240)
      if (a < 3) return
      setPx(buf, w, x, y, 80, 200 + ripple * 40, 255, a)
    }),
    'vfx.pulse': radial((buf, w, x, y, d) => {
      const ring = Math.pow(Math.max(0, 1 - Math.abs(d - 0.55) / 0.12), 3)
      const core = Math.pow(Math.max(0, 1 - d / 0.2), 2)
      const a = Math.min(255, (ring * 200 + core * 255) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 255, 160 + core * 80, 200 + ring * 40, a)
    }),
    'vfx.flare': radial((buf, w, x, y, d, ang) => {
      if (d > 1.05) return
      const streak = Math.pow(Math.max(0, Math.cos(ang * 2)), 4) * Math.pow(Math.max(0, 1 - d), 1.3)
      const bloom = Math.pow(Math.max(0, 1 - d / 0.35), 2)
      const a = Math.min(255, (streak * 180 + bloom * 220) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 255, 220 + bloom * 30, 140 + streak * 80, a)
    }),
    'vfx.ember': radial((buf, w, x, y, d) => {
      if (d > 1.05) return
      const n = fbm(x * 0.2, y * 0.2)
      const speck = n > 0.72 ? Math.pow(Math.max(0, 1 - d), 1.5) : 0
      const glow = Math.pow(Math.max(0, 1 - d / 0.4), 2.5) * 0.4
      const a = Math.min(255, (speck * 255 + glow * 160) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 255, 140 + speck * 80, 60 + glow * 40, a)
    }),
    'vfx.rain': (() => {
      const w = SIZE
      const h = SIZE
      const buf = rgbaBuf(w, h)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const streak = hash2(x * 0.3, y * 0.05)
          if (streak < 0.88) continue
          const len = 0.08 + hash2(x, y) * 0.15
          const v = (y / h) % len
          const a = v < len * 0.4 ? (1 - v / (len * 0.4)) * 180 : 0
          if (a < 3) continue
          setPx(buf, w, x, y, 170, 210, 255, a)
        }
      }
      return toDataUrl(encodePng(w, h, buf))
    })(),
    'vfx.snow': radial((buf, w, x, y, d) => {
      const n = fbm(x * 0.25, y * 0.25)
      const flake = n > 0.78 && d < 0.15 + n * 0.2 ? 1 : 0
      const drift = Math.pow(Math.max(0, 1 - d), 2) * 0.3
      const a = Math.min(255, (flake * 220 + drift * 100) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 240, 248, 255, a)
    }),
    'vfx.wind': (() => {
      const w = SIZE
      const h = SIZE
      const buf = rgbaBuf(w, h)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const u = x / w
          const v = y / h
          const curl = Math.sin(u * 8 + v * 4 + fbm(x * 0.06, y * 0.06) * 6)
          const streak = Math.pow(Math.max(0, 1 - Math.abs(curl) / 0.6), 3) * (1 - v * 0.4)
          const a = Math.min(255, streak * 160)
          if (a < 3) continue
          setPx(buf, w, x, y, 200, 240, 255, a)
        }
      }
      return toDataUrl(encodePng(w, h, buf))
    })(),
    'vfx.ghost': radial((buf, w, x, y, d) => {
      if (d > 1.05) return
      const wisp = fbm(x * 0.08, y * 0.08 + d * 2)
      const body = Math.pow(Math.max(0, 1 - (d + (wisp - 0.5) * 0.3)), 1.4)
      const a = body * (0.3 + wisp * 0.35) * 200
      if (a < 3) return
      setPx(buf, w, x, y, 200 + wisp * 40, 210 + wisp * 30, 255, a)
    }),
    'vfx.holy': radial((buf, w, x, y, d, ang) => {
      if (d > 1.02) return
      const rays = Math.pow(Math.max(0, Math.cos(ang * 8)), 10)
      const disc = Math.pow(Math.max(0, 1 - d / 0.5), 1.5)
      const a = Math.min(255, (rays * 200 + disc * 180) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 255, 240 + rays * 10, 180 + disc * 60, a)
    }),
    'vfx.dark': radial((buf, w, x, y, d) => {
      if (d > 1.05) return
      const n = fbm(x * 0.1, y * 0.1)
      const voidCore = Math.pow(Math.max(0, 1 - d / 0.35), 2.5)
      const edge = Math.pow(Math.max(0, 1 - Math.abs(d - 0.7 - n * 0.1) / 0.15), 2)
      const a = Math.min(255, (voidCore * 200 + edge * 120) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 40 + edge * 40, 20 + n * 30, 80 + voidCore * 40, a)
    }),
    'vfx.charge': radial((buf, w, x, y, d, ang) => {
      if (d > 1.02) return
      const coil = Math.pow(Math.max(0, Math.sin(ang * 6 + d * 10)), 2) * Math.pow(Math.max(0, 1 - d), 1.4)
      const core = Math.pow(Math.max(0, 1 - d / 0.25), 2)
      const a = Math.min(255, (coil * 180 + core * 220) | 0)
      if (a < 3) return
      setPx(buf, w, x, y, 120 + core * 100, 200 + coil * 40, 255, a)
    }),
  }
}

const byQ = {
  low: buildUrls(SIZES.low),
  medium: buildUrls(SIZES.medium),
  high: buildUrls(SIZES.high),
}
const ids = Object.keys(byQ.medium).sort()
const qEntries = ['low', 'medium', 'high']
  .map((q) => {
    const inner = ids
      .map((id) => `      ${JSON.stringify(id)}: ${JSON.stringify(byQ[q][id])}`)
      .join(',\n')
    return `    ${JSON.stringify(q)}: {\n${inner}\n    }`
  })
  .join(',\n')

const body = `/**
 * Sepzok WebGL VFX kit — alpha textures + spawnBurst helper.
 * Generated by scripts/generate-webgl-vfx-kit.mjs
 * Qualities: low(64) · medium(128) · high(256). Default medium.
 * Requires THREE for spawnBurst.
 */
;(function (global) {
  var QUALITIES = ['low', 'medium', 'high']
  var URLS_BY_Q = {
${qEntries}
  }
  var IDS = ${JSON.stringify(ids)}

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error('PocketWebGLVfx: 未知 quality「' + quality + '」。可用：' + QUALITIES.join(' | '))
    }
    return quality
  }

  function url(id, opts) {
    if (typeof id !== 'string' || !id) throw new Error('PocketWebGLVfx.url: id 必填')
    var q = resolveQuality(opts && opts.quality)
    var table = URLS_BY_Q[q]
    var u = table[id]
    if (!u) {
      throw new Error('PocketWebGLVfx: 未知 id「' + id + '」。可用：' + IDS.join(', '))
    }
    return u
  }

  function spawnBurst(scene, id, opts) {
    if (typeof THREE === 'undefined') {
      throw new Error('PocketWebGLVfx.spawnBurst: THREE 未加载')
    }
    if (!scene || typeof scene.add !== 'function') {
      throw new Error('PocketWebGLVfx.spawnBurst: scene 无效')
    }
    var o = opts || {}
    var texUrl = url(id, { quality: o.quality })
    var loader = new THREE.TextureLoader()
    var tex = loader.load(texUrl)
    tex.encoding = THREE.sRGBEncoding
    var mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    var root = new THREE.Group()
    root.position.set(o.x || 0, o.y || 0, o.z || 0)
    var count = typeof o.count === 'number' ? o.count : 8
    var sprites = []
    for (var i = 0; i < count; i++) {
      var sp = new THREE.Sprite(mat.clone ? mat.clone() : mat)
      var ang = (i / count) * Math.PI * 2
      var spd = 0.8 + (i % 3) * 0.25
      sp.userData.vx = Math.cos(ang) * spd
      sp.userData.vy = 0.4 + (i % 4) * 0.15
      sp.userData.vz = Math.sin(ang) * spd
      sp.scale.setScalar(o.scale || 0.6)
      root.add(sp)
      sprites.push(sp)
    }
    scene.add(root)
    var life = typeof o.life === 'number' ? o.life : 0.7
    var t = 0
    return {
      root: root,
      update: function (dt) {
        t += dt
        var k = 1 - t / life
        for (var j = 0; j < sprites.length; j++) {
          var s = sprites[j]
          s.position.x += s.userData.vx * dt
          s.position.y += s.userData.vy * dt
          s.position.z += s.userData.vz * dt
          s.material.opacity = Math.max(0, k)
          s.scale.setScalar((o.scale || 0.6) * (0.6 + k * 0.6))
        }
        if (t >= life) {
          scene.remove(root)
          return false
        }
        return true
      },
    }
  }

  global.PocketWebGLVfx = {
    version: 2,
    qualities: QUALITIES.slice(),
    ids: IDS.slice(),
    url: url,
    list: function () { return IDS.slice() },
    spawnBurst: spawnBurst,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`

writeFileSync(OUT, body, 'utf8')
const bytes = Buffer.byteLength(body)
console.log(`Wrote ${OUT} (${ids.length} vfx × 3q, ~${Math.round(bytes / 1024)} KB)`)
if (bytes > 3 * 1024 * 1024) {
  console.error(`FAIL: vfx-kit ${bytes} exceeds ${3 * 1024 * 1024}`)
  process.exit(1)
}
