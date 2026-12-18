import { paintMassCoverage } from './mass.ts'
import { flattenLayerToRaster, writeLayerRgba } from './ops.ts'
import { type FormMass, sampleMass } from './forms.ts'
import { type MaterialColors, shiftHue } from './materials.ts'
import {
  BAND_LOCAL,
  PART_BODY,
  PART_EMPTY,
  PART_LEAF,
  PART_STEM,
  clipPartMap,
  mixBandLit,
  type PartMap,
  underpaintPartMap,
} from './partMap.ts'
import { blend, parseColor, rasterizeLayer } from './raster.ts'
import type { DrawDoc } from './types.ts'

export type ShadeOpts = {
  lightAngle: number
  wrap?: number
  specPower?: number
  specStrength?: number
  bounceAmt?: number
  gloss?: number
}

const DEFAULT_WRAP = 0.35
const DEFAULT_SPEC_POWER = 48
const DEFAULT_SPEC_STRENGTH = 0.55
const DEFAULT_BOUNCE = 0.22

export type PartShadeColors = {
  body: MaterialColors
  stem: MaterialColors
  leaf: MaterialColors
}

export function shadePartMapOnLayer(
  doc: DrawDoc,
  layerId: string,
  map: PartMap,
  masses: FormMass[],
  colors: PartShadeColors,
  opts: ShadeOpts,
): DrawDoc {
  const flat = flattenLayerToRaster(doc, layerId)
  const layer = flat.layers.find((l) => l.id === layerId)
  if (!layer) throw new Error('没有选中的图层')
  const rgba = rasterizeLayer(flat, layer)
  const bodyPal = shadePalette(colors.body)
  const stemPal = shadePalette(colors.stem)
  const leafPal = shadePalette(colors.leaf)
  underpaintPartMap(rgba, map, {
    body: bandFlatsFrom(bodyPal),
    stem: bandFlatsFrom(stemPal),
    leaf: bandFlatsFrom(leafPal),
  })
  shadePartMap(rgba, map, masses, colors, opts)
  for (const mass of masses) {
    if (mass.kind !== 'body' || mass.name.includes('瓣')) continue
    modulateValue(rgba, flat.width, flat.height, mass, opts.lightAngle, map.ids, PART_BODY, map.dent)
    modulateValue(rgba, flat.width, flat.height, mass, opts.lightAngle + 108, map.ids, PART_BODY, map.dent)
  }
  clipPartMap(rgba, map)
  return writeLayerRgba(flat, rgba, layer.id)
}

export function shadePartMap(
  buf: Uint8ClampedArray,
  map: PartMap,
  masses: FormMass[],
  colors: PartShadeColors,
  opts: ShadeOpts,
) {
  const pals = {
    body: shadePalette(colors.body),
    stem: shadePalette(colors.stem),
    leaf: shadePalette(colors.leaf),
  }
  const wrap = opts.wrap ?? DEFAULT_WRAP
  const specPower = opts.specPower ?? DEFAULT_SPEC_POWER
  const bounceAmt = opts.bounceAmt ?? DEFAULT_BOUNCE
  const rad = (opts.lightAngle * Math.PI) / 180
  const L = norm3(Math.cos(rad), Math.sin(rad), 0.55)
  const n = Math.min(map.ids.length, buf.length / 4)
  for (let i = 0; i < n; i += 1) {
    const id = map.ids[i]!
    const cover = map.cover[i]! / 255
    if (id === PART_EMPTY || cover <= 0.02) continue
    const px = i % map.width
    const py = (i - px) / map.width
    const dentCover = map.dent[i]! / 255
    const lit = sampleLighting(px, py, id, masses, opts.lightAngle, dentCover)
    const kind = id === PART_STEM ? 'stem' : id === PART_LEAF ? 'leaf' : 'body'
    const pal = kind === 'stem' ? pals.stem : kind === 'leaf' ? pals.leaf : pals.body
    const paintCover = kind === 'body' ? cover : Math.max(cover, cover > 0.12 ? 0.86 : cover)
    const band = map.bands[i] || BAND_LOCAL
    const kindWrap = kind === 'stem' ? 0.28 : kind === 'leaf' ? 0.42 : wrap
    const kindSpecPower = kind === 'stem' ? 28 : kind === 'leaf' ? 18 : specPower
    const ndotl = Math.max(0, lit.n[0] * L[0] + lit.n[1] * L[1] + lit.n[2] * L[2])
    const continuous = clamp01((ndotl + kindWrap) / (1 + kindWrap))
    const specGate = clamp01((continuous - 0.78) / 0.16)
    const kindSpec =
      (kind === 'stem' ? 0.16 : kind === 'leaf' ? 0.12 : opts.specStrength ?? DEFAULT_SPEC_STRENGTH) *
      (opts.gloss ?? lit.gloss) *
      (0.08 + 0.92 * specGate) *
      (1 - dentCover * 0.7)
    writeShade(
      buf,
      map.width,
      px,
      py,
      lit.n,
      lit.d2,
      kind,
      pal,
      L,
      kindWrap,
      kindSpecPower,
      kindSpec,
      bounceAmt,
      paintCover,
      kind === 'body' ? dentCover : 0,
      mixBandLit(band, continuous) * (kind === 'body' ? 1 - dentCover * 0.5 : 1),
    )
  }
}

export function shadeMassesOnLayer(
  doc: DrawDoc,
  layerId: string,
  masses: FormMass[],
  colors: MaterialColors,
  opts: ShadeOpts,
): DrawDoc {
  const flat = flattenLayerToRaster(doc, layerId)
  const layer = flat.layers.find((l) => l.id === layerId)
  if (!layer) throw new Error('没有选中的图层')
  const rgba = rasterizeLayer(flat, layer)
  shadeMasses(rgba, flat.width, flat.height, masses, colors, opts)
  for (const mass of masses) {
    if (mass.kind !== 'body' || mass.name.includes('瓣')) continue
    modulateValue(rgba, flat.width, flat.height, mass, opts.lightAngle)
    modulateValue(rgba, flat.width, flat.height, mass, opts.lightAngle + 108)
  }
  return writeLayerRgba(flat, rgba, layer.id)
}

export function modulateValue(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  mass: FormMass,
  lightAngle: number,
  ids?: Uint8Array,
  keepId?: number,
  dent?: Uint8Array,
) {
  const cover = new Uint8ClampedArray(width * height * 4)
  paintMassCoverage(cover, width, height, {
    x: mass.x,
    y: mass.y,
    w: mass.w,
    h: mass.h,
    color: '#ffffff',
    role: 'local',
    direction: lightAngle + 38,
    shape: mass.shape,
  })
  const n = Math.min(buf.length, cover.length)
  for (let i = 0; i < n; i += 4) {
    const a = cover[i + 3]!
    if (a <= 0 || buf[i + 3]! < 8) continue
    if (ids && keepId !== undefined && ids[i / 4] !== keepId) continue
    if (dent && dent[i / 4]! > 13) continue
    const t = (cover[i]! / 255 - 0.52) * 0.3 * (a / 255)
    buf[i] = clampByte(buf[i]! * (1 + t))
    buf[i + 1] = clampByte(buf[i + 1]! * (1 + t))
    buf[i + 2] = clampByte(buf[i + 2]! * (1 + t))
  }
}

export function shadeMasses(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  masses: FormMass[],
  colors: MaterialColors,
  opts: ShadeOpts,
) {
  const pal = shadePalette(colors)
  const wrap = opts.wrap ?? DEFAULT_WRAP
  const specPower = opts.specPower ?? DEFAULT_SPEC_POWER
  const bounceAmt = opts.bounceAmt ?? DEFAULT_BOUNCE
  const rad = (opts.lightAngle * Math.PI) / 180
  const L = norm3(Math.cos(rad), Math.sin(rad), 0.55)
  const box = unionBox(masses, width, height)
  if (!box) return
  for (let py = box.y0; py < box.y1; py += 1) {
    for (let px = box.x0; px < box.x1; px += 1) {
      let nx = 0
      let ny = 0
      let nz = 0
      let wt = 0
      let kind: FormMass['kind'] = 'body'
      let gloss = 0
      let d2 = 1
      let cover = 0
      let dentCover = 0
      let dentNx = 0
      let dentNy = 0
      let dentNz = 0
      let cheekNx = 0
      let cheekNy = 0
      let cheekNz = 0
      let cheekWt = 0
      for (const mass of masses) {
        const sample = sampleMass(px, py, mass, opts.lightAngle)
        if (!sample || sample.coverage <= 0.02) continue
        if (mass.kind === 'dent') {
          dentCover = Math.max(dentCover, sample.coverage)
          dentNx += sample.nx * sample.coverage
          dentNy += sample.ny * sample.coverage
          dentNz += sample.nz * sample.coverage
          continue
        }
        const w = (sample.nz * sample.nz + 0.08) * sample.coverage
        cover = Math.max(cover, sample.coverage)
        gloss = Math.max(gloss, glossFor(mass))
        kind = mass.kind === 'body' ? kind : mass.kind
        d2 = Math.min(d2, sample.d2)
        if (mass.kind === 'body' && mass.name.includes('瓣')) {
          cheekNx += sample.nx * w
          cheekNy += sample.ny * w
          cheekNz += sample.nz * w
          cheekWt += w
          continue
        }
        nx += sample.nx * w
        ny += sample.ny * w
        nz += sample.nz * w
        wt += w
      }
      if (wt <= 0 && cheekWt <= 0) continue
      let n = wt > 0 ? norm3(nx, ny, nz) : norm3(cheekNx, cheekNy, cheekNz)
      if (dentCover > 0.02) {
        const dn = norm3(dentNx, dentNy, dentNz)
        const k = dentCover * 0.48
        n = norm3(n[0] + (dn[0] - n[0]) * k, n[1] + (dn[1] - n[1]) * k, n[2] + (dn[2] - n[2]) * k)
      }
      const specStrength = (opts.specStrength ?? DEFAULT_SPEC_STRENGTH) * (opts.gloss ?? gloss)
      writeShade(
        buf,
        width,
        px,
        py,
        n,
        d2,
        kind,
        pal,
        L,
        wrap,
        specPower,
        specStrength * (1 - dentCover * 0.7),
        bounceAmt,
        cover,
        dentCover,
      )
    }
  }
}

export function shadePalette(colors: MaterialColors) {
  return {
    local: parseColor(colors.local),
    shadow: parseColor(colors.shadow),
    light: parseColor(colors.light),
    bounce: parseColor(colors.bounce),
    spec: parseColor(colors.spec),
    ground: parseColor(colors.ground || shiftHue(colors.shadow, -20, 0.1, 0.1)),
  }
}

function writeShade(
  buf: Uint8ClampedArray,
  width: number,
  px: number,
  py: number,
  n: [number, number, number],
  d2: number,
  kind: FormMass['kind'],
  pal: ReturnType<typeof shadePalette>,
  L: [number, number, number],
  wrap: number,
  specPower: number,
  specStrength: number,
  bounceAmt: number,
  cover = 1,
  dentCover = 0,
  wrapLitOverride?: number,
) {
  const ndotl = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2])
  const wrapLit = wrapLitOverride ?? clamp01((ndotl + wrap) / (1 + wrap))
  let r = lerp(pal.shadow[0], pal.local[0], wrapLit)
  let g = lerp(pal.shadow[1], pal.local[1], wrapLit)
  let b = lerp(pal.shadow[2], pal.local[2], wrapLit)
  if (wrapLit > 0.78) {
    const t = (wrapLit - 0.78) / 0.22
    r = lerp(r, pal.light[0], t)
    g = lerp(g, pal.light[1], t)
    b = lerp(b, pal.light[2], t)
  }
  if (dentCover > 0.02) {
    const k = Math.pow(dentCover, 0.55) * 0.88
    r = lerp(r, pal.shadow[0], k)
    g = lerp(g, pal.shadow[1], k)
    b = lerp(b, pal.shadow[2], k)
  }
  if (kind === 'body' && n[1] < -0.22 && dentCover <= 0.05) {
    const lift = ((-0.22 - n[1]) / 0.78) * 0.16
    r = lerp(r, pal.local[0], lift)
    g = lerp(g, pal.local[1], lift)
    b = lerp(b, pal.local[2], lift)
  }
  const down = clamp01(n[1])
  if (down > 0.18 && ndotl < 0.5) {
    const k = bounceAmt * ((down - 0.18) / 0.82) * (1 - ndotl)
    r = lerp(r, pal.ground[0], k)
    g = lerp(g, pal.ground[1], k)
    b = lerp(b, pal.ground[2], k)
  }
  const hz = n[2] + L[2]
  const hx = n[0] + L[0]
  const hy = n[1] + L[1]
  const hlen = Math.hypot(hx, hy, hz) || 1
  const nh = Math.max(0, (n[0] * hx + n[1] * hy + n[2] * hz) / hlen)
  const spec = Math.min(
    0.82,
    Math.pow(nh, specPower) * specStrength * 0.62 + Math.pow(nh, specPower * 2.6) * specStrength * 0.5,
  )
  if (spec > 0.002) {
    r = lerp(r, pal.spec[0], spec)
    g = lerp(g, pal.spec[1], spec)
    b = lerp(b, pal.spec[2], spec)
  }
  const rim = clamp01((d2 - 0.7) / 0.24) * clamp01(ndotl)
  if (rim > 0 && kind === 'body') {
    r = lerp(r, pal.light[0], rim * 0.26)
    g = lerp(g, pal.light[1], rim * 0.26)
    b = lerp(b, pal.light[2], rim * 0.26)
  }
  const streak = Math.sin((n[0] * -L[1] + n[1] * L[0]) * 16 + hash01(px >> 2, py >> 2) * 3) * 8
  const rimQuiet = 1 - clamp01((d2 - 0.52) / 0.42)
  const grain = ((hash01(px, py) * 2 - 1) * 7 + streak) * (1 - clamp01(spec * 1.4)) * rimQuiet
  r = clampByte(r + grain)
  g = clampByte(g + grain * 0.68)
  b = clampByte(b + grain * 0.5)
  const i = (py * width + px) * 4
  const da = buf[i + 3]!
  const mix = kind === 'leaf' || kind === 'stem' ? cover : 1
  const outA = Math.round(255 * (kind === 'body' ? 1 : Math.max(mix, 0.2)))
  if (da > 0) {
    const k = (0.72 + 0.18 * n[2]) * mix
    buf[i] = Math.round(lerp(buf[i]!, r, k))
    buf[i + 1] = Math.round(lerp(buf[i + 1]!, g, k))
    buf[i + 2] = Math.round(lerp(buf[i + 2]!, b, k))
    buf[i + 3] = Math.max(da, outA)
  } else {
    blend(buf, i, r, g, b, outA)
  }
}

function unionBox(masses: FormMass[], width: number, height: number) {
  if (!masses.length) return null
  let x0 = width
  let y0 = height
  let x1 = 0
  let y1 = 0
  for (const mass of masses) {
    x0 = Math.min(x0, Math.floor(mass.x))
    y0 = Math.min(y0, Math.floor(mass.y))
    x1 = Math.max(x1, Math.ceil(mass.x + mass.w))
    y1 = Math.max(y1, Math.ceil(mass.y + mass.h))
  }
  const pad = Math.ceil(Math.max(16, (x1 - x0) * 0.1, (y1 - y0) * 0.1))
  return {
    x0: Math.max(0, x0 - pad),
    y0: Math.max(0, y0 - pad),
    x1: Math.min(width, x1 + pad),
    y1: Math.min(height, y1 + pad),
  }
}

function sampleLighting(
  px: number,
  py: number,
  id: number,
  masses: FormMass[],
  lightAngle: number,
  dentCover: number,
): { n: [number, number, number]; d2: number; gloss: number } {
  let nx = 0
  let ny = 0
  let nz = 0
  let wt = 0
  let d2 = 1
  let gloss = id === PART_STEM || id === PART_LEAF ? 0.18 : 1
  let cheekNx = 0
  let cheekNy = 0
  let cheekNz = 0
  let cheekWt = 0
  let dentNx = 0
  let dentNy = 0
  let dentNz = 0
  for (const mass of masses) {
    if (mass.kind === 'dent') {
      if (id !== PART_BODY) continue
      const sample = sampleMass(px, py, mass, lightAngle)
      if (!sample || sample.coverage <= 0.02) continue
      dentNx += sample.nx * sample.coverage
      dentNy += sample.ny * sample.coverage
      dentNz += sample.nz * sample.coverage
      continue
    }
    if (partIdFor(mass) !== id) continue
    const sample = sampleMass(px, py, mass, lightAngle)
    if (!sample || sample.coverage <= 0.02) continue
    const w = (sample.nz * sample.nz + 0.08) * sample.coverage
    gloss = Math.max(gloss, glossFor(mass))
    d2 = Math.min(d2, sample.d2)
    if (mass.kind === 'body' && mass.name.includes('瓣')) {
      cheekNx += sample.nx * w
      cheekNy += sample.ny * w
      cheekNz += sample.nz * w
      cheekWt += w
      continue
    }
    nx += sample.nx * w
    ny += sample.ny * w
    nz += sample.nz * w
    wt += w
  }
  let n: [number, number, number] =
    wt > 0 ? norm3(nx, ny, nz) : cheekWt > 0 ? norm3(cheekNx, cheekNy, cheekNz) : defaultNormal(id)
  if (dentCover > 0.02 && (dentNx || dentNy || dentNz)) {
    const dn = norm3(dentNx, dentNy, dentNz)
    const k = dentCover * 0.48
    n = norm3(n[0] + (dn[0] - n[0]) * k, n[1] + (dn[1] - n[1]) * k, n[2] + (dn[2] - n[2]) * k)
  }
  if (wt <= 0 && cheekWt <= 0) d2 = 0.4
  return { n, d2, gloss }
}

function partIdFor(mass: FormMass): number {
  if (mass.kind === 'stem') return PART_STEM
  if (mass.kind === 'leaf') return PART_LEAF
  return PART_BODY
}

function defaultNormal(id: number): [number, number, number] {
  if (id === PART_STEM) return norm3(0.08, -0.22, 0.96)
  if (id === PART_LEAF) return norm3(0.12, -0.08, 0.98)
  return [0, 0, 1]
}

function glossFor(mass: FormMass): number {
  if (mass.kind === 'leaf' || mass.kind === 'stem') return 0.18
  if (mass.kind === 'dent') return 0.08
  if (mass.kind === 'mouth') return 0.7
  return 1
}

function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, n))
}

function bandFlatsFrom(pal: ReturnType<typeof shadePalette>) {
  return {
    shadow: rgb3(pal.shadow),
    bounce: rgb3(pal.ground),
    local: rgb3(pal.local),
    light: rgb3(pal.light),
    highlight: rgb3(pal.spec),
  }
}

function rgb3(c: number[]): [number, number, number] {
  return [c[0]!, c[1]!, c[2]!]
}

function hash01(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h >>> 0) % 1000) / 1000
}
