import { flattenLayerToRaster, writeLayerRgba } from './ops.ts'
import { blend, rasterizeLayer } from './raster.ts'
import { type FormMass, type FormRecipe, sampleMass, stemPointAt } from './forms.ts'
import type { DrawDoc } from './types.ts'

export const PART_EMPTY = 0
export const PART_BODY = 1
export const PART_DENT = 2
export const PART_STEM = 3
export const PART_LEAF = 4

export const BAND_EMPTY = 0
export const BAND_SHADOW = 1
export const BAND_BOUNCE = 2
export const BAND_LOCAL = 3
export const BAND_LIGHT = 4
export const BAND_HIGHLIGHT = 5
export const BAND_DENT = 6

const LIGHT_WRAP = 0.35

export const PART_FLAT: Record<number, [number, number, number]> = {
  [PART_BODY]: [194, 58, 43],
  [PART_DENT]: [90, 24, 16],
  [PART_STEM]: [106, 70, 48],
  [PART_LEAF]: [61, 107, 42],
}

const BAND_FLAT: Record<number, Record<number, [number, number, number]>> = {
  [PART_BODY]: {
    [BAND_SHADOW]: [122, 31, 24],
    [BAND_BOUNCE]: [106, 42, 24],
    [BAND_LOCAL]: [194, 58, 43],
    [BAND_LIGHT]: [232, 106, 74],
    [BAND_HIGHLIGHT]: [244, 196, 176],
    [BAND_DENT]: [90, 24, 16],
  },
  [PART_STEM]: {
    [BAND_SHADOW]: [61, 40, 24],
    [BAND_BOUNCE]: [72, 48, 28],
    [BAND_LOCAL]: [106, 70, 48],
    [BAND_LIGHT]: [138, 98, 64],
    [BAND_HIGHLIGHT]: [168, 128, 88],
    [BAND_DENT]: [61, 40, 24],
  },
  [PART_LEAF]: {
    [BAND_SHADOW]: [32, 58, 22],
    [BAND_BOUNCE]: [40, 68, 28],
    [BAND_LOCAL]: [61, 107, 42],
    [BAND_LIGHT]: [92, 148, 64],
    [BAND_HIGHLIGHT]: [140, 188, 110],
    [BAND_DENT]: [32, 58, 22],
  },
}

const KIND_ID: Record<FormMass['kind'], number> = {
  body: PART_BODY,
  dent: PART_DENT,
  stem: PART_STEM,
  leaf: PART_LEAF,
  neck: PART_BODY,
  shoulder: PART_BODY,
  mouth: PART_BODY,
}

const KIND_PRIORITY: Record<FormMass['kind'], number> = {
  leaf: 4,
  stem: 3,
  mouth: 2,
  neck: 2,
  shoulder: 2,
  body: 1,
  dent: 0,
}

export type PartMap = {
  width: number
  height: number
  ids: Uint8Array
  cover: Uint8Array
  dent: Uint8Array
  bands: Uint8Array
  values: Uint8Array
}

export type BandPalette = {
  shadow: [number, number, number]
  bounce: [number, number, number]
  local: [number, number, number]
  light: [number, number, number]
  highlight: [number, number, number]
}

export type PartBandFlats = {
  body: BandPalette
  stem: BandPalette
  leaf: BandPalette
}

export function rasterizePartMap(width: number, height: number, recipe: FormRecipe, lightAngle = 225): PartMap {
  const ids = new Uint8Array(width * height)
  const cover = new Uint8Array(width * height)
  const dent = new Uint8Array(width * height)
  const bands = new Uint8Array(width * height)
  const values = new Uint8Array(width * height)
  const map: PartMap = { width, height, ids, cover, dent, bands, values }
  const box = unionBox(recipe.parts, width, height)
  if (!box) return map
  for (let py = box.y0; py < box.y1; py += 1) {
    for (let px = box.x0; px < box.x1; px += 1) {
      let bestId = PART_EMPTY
      let bestCover = 0
      let bestPri = -1
      let dentCover = 0
      for (const mass of recipe.parts) {
        const sample = sampleMass(px, py, mass, lightAngle)
        if (!sample || sample.coverage <= 0.02) continue
        if (mass.kind === 'dent') {
          dentCover = Math.max(dentCover, sample.coverage)
          continue
        }
        const pri = KIND_PRIORITY[mass.kind]
        if (pri > bestPri || (pri === bestPri && sample.coverage > bestCover)) {
          bestPri = pri
          bestCover = sample.coverage
          bestId = KIND_ID[mass.kind]
        }
      }
      const i = py * width + px
      if (bestCover > 0.02) {
        ids[i] = bestId
        cover[i] = Math.round(255 * bestCover)
      }
      if (dentCover > 0.02) dent[i] = Math.round(255 * dentCover)
    }
  }
  bridgeJoints(map, recipe, lightAngle)
  assignLightingBands(map, recipe, lightAngle)
  liftStemJoins(map)
  return map
}

export const BAND_BLEND = 0.82

export function wrapLitForBand(band: number): number {
  if (band === BAND_HIGHLIGHT) return 0.96
  if (band === BAND_LIGHT) return 0.82
  if (band === BAND_LOCAL) return 0.52
  if (band === BAND_BOUNCE) return 0.28
  if (band === BAND_DENT) return 0.2
  if (band === BAND_SHADOW) return 0.16
  return 0.52
}

export function mixBandLit(band: number, continuous: number): number {
  return wrapLitForBand(band) + (continuous - wrapLitForBand(band)) * BAND_BLEND
}

export function partMapToRgba(map: PartMap, flats?: Partial<Record<number, [number, number, number]>>): Uint8ClampedArray {
  const out = new Uint8ClampedArray(map.width * map.height * 4)
  for (let i = 0; i < map.ids.length; i += 1) {
    const id = map.ids[i]!
    const a = map.cover[i]!
    if (id === PART_EMPTY || a <= 0) continue
    const band = map.bands[i] || BAND_LOCAL
    const hard = flats?.[id] || bandFlat(id, band)
    const soft = flats?.[id] || rampFlat(id, (map.values[i] || Math.round(wrapLitForBand(band) * 255)) / 255)
    const o = i * 4
    const mixed = [
      hard[0] + (soft[0] - hard[0]) * 0.72,
      hard[1] + (soft[1] - hard[1]) * 0.72,
      hard[2] + (soft[2] - hard[2]) * 0.72,
    ]
    const dentK = id === PART_BODY ? Math.pow(map.dent[i]! / 255, 0.7) * 0.55 : 0
    const dentRgb = bandFlat(id, BAND_DENT)
    out[o] = Math.round(mixed[0] + (dentRgb[0] - mixed[0]) * dentK)
    out[o + 1] = Math.round(mixed[1] + (dentRgb[1] - mixed[1]) * dentK)
    out[o + 2] = Math.round(mixed[2] + (dentRgb[2] - mixed[2]) * dentK)
    out[o + 3] = a
  }
  return out
}

export function underpaintPartMap(buf: Uint8ClampedArray, map: PartMap, flats: PartBandFlats) {
  for (let i = 0; i < map.ids.length; i += 1) {
    const id = map.ids[i]!
    const cover = map.cover[i]! / 255
    if (id === PART_EMPTY || cover <= 0.02) continue
    const band = map.bands[i] || BAND_LOCAL
    const hard = paletteFor(id, band, flats)
    const soft = rampPalette(id, (map.values[i] || Math.round(wrapLitForBand(band) * 255)) / 255, flats)
    const mixed = [
      hard[0] + (soft[0] - hard[0]) * 0.72,
      hard[1] + (soft[1] - hard[1]) * 0.72,
      hard[2] + (soft[2] - hard[2]) * 0.72,
    ]
    const dentK = id === PART_BODY ? Math.pow(map.dent[i]! / 255, 0.7) * 0.55 : 0
    const dentRgb = paletteFor(id, BAND_DENT, flats)
    const rgb: [number, number, number] = [
      Math.round(mixed[0] + (dentRgb[0] - mixed[0]) * dentK),
      Math.round(mixed[1] + (dentRgb[1] - mixed[1]) * dentK),
      Math.round(mixed[2] + (dentRgb[2] - mixed[2]) * dentK),
    ]
    const solid = id === PART_STEM || id === PART_LEAF ? Math.max(cover, cover > 0.12 ? 0.86 : cover) : cover
    blend(buf, i * 4, rgb[0], rgb[1], rgb[2], Math.round(255 * solid))
  }
}

export function clipLayerToPartMap(doc: DrawDoc, layerId: string, map: PartMap): DrawDoc {
  const flat = flattenLayerToRaster(doc, layerId)
  const layer = flat.layers.find((l) => l.id === layerId)
  if (!layer) throw new Error('没有选中的图层')
  const rgba = rasterizeLayer(flat, layer)
  clipPartMap(rgba, map)
  return writeLayerRgba(flat, rgba, layer.id)
}

export function clipPartMap(buf: Uint8ClampedArray, map: PartMap) {
  const n = Math.min(map.ids.length, buf.length / 4)
  for (let i = 0; i < n; i += 1) {
    const cover = map.cover[i]! / 255
    const a = i * 4 + 3
    if (cover <= 0) {
      buf[a] = 0
      continue
    }
    const id = map.ids[i]!
    if (id === PART_STEM || id === PART_LEAF) {
      if (cover > 0.12) buf[a] = Math.max(buf[a]!, Math.round(255 * Math.max(cover, 0.86)))
      else buf[a] = Math.round(buf[a]! * cover)
    } else if (cover < 1) {
      buf[a] = Math.round(buf[a]! * cover)
    }
  }
}

export function partsTouch(map: PartMap, fromId: number, toId: number): boolean {
  const { width: w, height: h, ids, cover } = map
  const seen = new Uint8Array(w * h)
  const stack: number[] = []
  for (let i = 0; i < ids.length; i += 1) {
    if (ids[i] !== fromId || cover[i]! <= 40) continue
    seen[i] = 1
    stack.push(i)
  }
  while (stack.length) {
    const p = stack.pop()!
    const x = p % w
    const y = (p - x) / w
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      const n = ny * w + nx
      if (cover[n]! <= 40) continue
      if (ids[n] === toId) return true
      if (ids[n] !== fromId || seen[n]) continue
      seen[n] = 1
      stack.push(n)
    }
  }
  return false
}

export function leafPetiole(mass: FormMass): { x: number; y: number } {
  const cx = mass.x + mass.w / 2
  const cy = mass.y + mass.h / 2
  const hx = Math.max(1, mass.w / 2)
  const ang = ((mass.direction ?? 22) * Math.PI) / 180
  return { x: cx - hx * Math.cos(ang), y: cy - hx * Math.sin(ang) }
}

function assignLightingBands(map: PartMap, recipe: FormRecipe, lightAngle: number) {
  const rad = (lightAngle * Math.PI) / 180
  const L = norm3(Math.cos(rad), Math.sin(rad), 0.55)
  for (let i = 0; i < map.ids.length; i += 1) {
    const id = map.ids[i]!
    if (id === PART_EMPTY || map.cover[i]! <= 5) continue
    const px = i % map.width
    const py = (i - px) / map.width
    const n = sampleNormal(px, py, id, recipe.parts, lightAngle)
    const dentCover = map.dent[i]! / 255
    const ndotl = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2])
    const wrapLit = clamp01((ndotl + LIGHT_WRAP) / (1 + LIGHT_WRAP))
    map.bands[i] = lightingBand(id, wrapLit, ndotl, n[1], dentCover)
    map.values[i] = Math.round(255 * wrapLit)
  }
}

function liftStemJoins(map: PartMap) {
  const { width: w, height: h, ids, cover, bands } = map
  for (let i = 0; i < ids.length; i += 1) {
    if (ids[i] !== PART_STEM || cover[i]! <= 40) continue
    if (bands[i]! >= BAND_LOCAL) continue
    const x = i % w
    const y = (i - x) / w
    let nextToBody = false
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      if (ids[ny * w + nx] === PART_BODY && cover[ny * w + nx]! > 40) nextToBody = true
    }
    if (nextToBody) bands[i] = BAND_LOCAL
  }
}

function lightingBand(id: number, wrapLit: number, ndotl: number, ny: number, dentCover: number): number {
  if (id === PART_BODY && dentCover > 0.55) return BAND_DENT
  if (id === PART_STEM || id === PART_LEAF) {
    if (wrapLit > 0.72) return BAND_LIGHT
    if (wrapLit > 0.38) return BAND_LOCAL
    return BAND_SHADOW
  }
  if (wrapLit > 0.9 && ndotl > 0.72) return BAND_HIGHLIGHT
  if (wrapLit > 0.72) return BAND_LIGHT
  if (wrapLit > 0.38) return BAND_LOCAL
  if (ny > 0.28 && ndotl < 0.35) return BAND_BOUNCE
  return BAND_SHADOW
}

function sampleNormal(
  px: number,
  py: number,
  id: number,
  parts: FormMass[],
  lightAngle: number,
): [number, number, number] {
  let nx = 0
  let ny = 0
  let nz = 0
  let wt = 0
  for (const mass of parts) {
    if (mass.kind === 'dent') continue
    if (KIND_ID[mass.kind] !== id) continue
    const sample = sampleMass(px, py, mass, lightAngle)
    if (!sample || sample.coverage <= 0.02) continue
    const w = (sample.nz * sample.nz + 0.08) * sample.coverage
    nx += sample.nx * w
    ny += sample.ny * w
    nz += sample.nz * w
    wt += w
  }
  if (wt <= 0) return defaultNormal(id)
  return norm3(nx, ny, nz)
}

function defaultNormal(id: number): [number, number, number] {
  if (id === PART_STEM) return norm3(0.08, -0.22, 0.96)
  if (id === PART_LEAF) return norm3(0.12, -0.08, 0.98)
  return [0, 0, 1]
}

function bandFlat(id: number, band: number): [number, number, number] {
  return BAND_FLAT[id]?.[band] || BAND_FLAT[PART_BODY]![BAND_LOCAL]!
}

function rampFlat(id: number, wrapLit: number): [number, number, number] {
  const stops: Array<[number, [number, number, number]]> = [
    [0.16, bandFlat(id, BAND_SHADOW)],
    [0.28, bandFlat(id, BAND_BOUNCE)],
    [0.52, bandFlat(id, BAND_LOCAL)],
    [0.82, bandFlat(id, BAND_LIGHT)],
    [0.96, bandFlat(id, BAND_HIGHLIGHT)],
  ]
  return rampStops(wrapLit, stops)
}

function rampPalette(id: number, wrapLit: number, flats: PartBandFlats): [number, number, number] {
  const pal = id === PART_STEM ? flats.stem : id === PART_LEAF ? flats.leaf : flats.body
  return rampStops(wrapLit, [
    [0.16, pal.shadow],
    [0.28, pal.bounce],
    [0.52, pal.local],
    [0.82, pal.light],
    [0.96, pal.highlight],
  ])
}

function rampStops(t: number, stops: Array<[number, [number, number, number]]>): [number, number, number] {
  if (t <= stops[0]![0]) return stops[0]![1]
  const last = stops[stops.length - 1]!
  if (t >= last[0]) return last[1]
  for (let i = 1; i < stops.length; i += 1) {
    const prev = stops[i - 1]!
    const next = stops[i]!
    if (t > next[0]) continue
    const u = (t - prev[0]) / (next[0] - prev[0])
    return [
      Math.round(prev[1][0] + (next[1][0] - prev[1][0]) * u),
      Math.round(prev[1][1] + (next[1][1] - prev[1][1]) * u),
      Math.round(prev[1][2] + (next[1][2] - prev[1][2]) * u),
    ]
  }
  return last[1]
}

function paletteFor(id: number, band: number, flats: PartBandFlats): [number, number, number] {
  const pal = id === PART_STEM ? flats.stem : id === PART_LEAF ? flats.leaf : flats.body
  if (band === BAND_SHADOW) return pal.shadow
  if (band === BAND_BOUNCE) return pal.bounce
  if (band === BAND_LIGHT) return pal.light
  if (band === BAND_HIGHLIGHT) return pal.highlight
  if (band === BAND_DENT) return pal.shadow
  return pal.local
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

function bridgeJoints(map: PartMap, recipe: FormRecipe, lightAngle: number) {
  const stems = recipe.extras.filter((p) => p.kind === 'stem')
  const leaves = recipe.extras.filter((p) => p.kind === 'leaf')
  const bodies = recipe.bodies
  for (const stem of stems) {
    if (!bodies.length) continue
    if (!partsTouch(map, PART_STEM, PART_BODY)) {
      const base = stemPointAt(stem, 0)
      const host = nearestBodyPoint(base, bodies, lightAngle) || bodyCenter(bodies[0]!)
      stampCapsule(map, base.x, base.y, host.x, host.y, stemRadius(stem), PART_STEM)
    }
    for (const leaf of leaves) {
      if (partsTouch(map, PART_LEAF, PART_STEM)) continue
      const petiole = leafPetiole(leaf)
      const attach = stemPointAt(stem, 0.35)
      stampCapsule(map, petiole.x, petiole.y, attach.x, attach.y, leafRadius(leaf), PART_LEAF)
    }
  }
}

function stampCapsule(map: PartMap, x0: number, y0: number, x1: number, y1: number, radius: number, id: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)))
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps
    stampDisk(map, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radius, id)
  }
}

function stampDisk(map: PartMap, cx: number, cy: number, radius: number, id: number) {
  const r = Math.max(2.5, radius)
  const x0 = Math.max(0, Math.floor(cx - r))
  const y0 = Math.max(0, Math.floor(cy - r))
  const x1 = Math.min(map.width - 1, Math.ceil(cx + r))
  const y1 = Math.min(map.height - 1, Math.ceil(cy + r))
  const r2 = r * r
  for (let py = y0; py <= y1; py += 1) {
    for (let px = x0; px <= x1; px += 1) {
      const dx = px + 0.5 - cx
      const dy = py + 0.5 - cy
      const d2 = dx * dx + dy * dy
      if (d2 > r2) continue
      const i = py * map.width + px
      const existing = map.ids[i]!
      if (existing !== PART_EMPTY && existing !== id && map.cover[i]! >= 80) continue
      const edge = 1 - Math.sqrt(d2) / r
      const next = Math.round(255 * Math.max(0.86, edge))
      map.ids[i] = id
      map.cover[i] = Math.max(map.cover[i]!, next)
    }
  }
}

function nearestBodyPoint(
  from: { x: number; y: number },
  bodies: FormMass[],
  lightAngle: number,
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null
  let bestD = Number.POSITIVE_INFINITY
  for (const body of bodies) {
    const x0 = Math.floor(body.x)
    const y0 = Math.floor(body.y)
    const x1 = Math.ceil(body.x + body.w)
    const y1 = Math.ceil(body.y + body.h)
    for (let py = y0; py <= y1; py += 2) {
      for (let px = x0; px <= x1; px += 2) {
        const sample = sampleMass(px, py, body, lightAngle)
        if (!sample || sample.coverage < 0.2) continue
        const d = Math.hypot(px - from.x, py - from.y)
        if (d < bestD) {
          bestD = d
          best = { x: px, y: py }
        }
      }
    }
  }
  return best
}

function bodyCenter(body: FormMass): { x: number; y: number } {
  return { x: body.x + body.w / 2, y: body.y + body.h / 2 }
}

function stemRadius(stem: FormMass): number {
  return Math.max(2.6, stem.w * 0.54)
}

function leafRadius(leaf: FormMass): number {
  return Math.max(2.5, Math.min(leaf.w, leaf.h) * 0.42)
}

function unionBox(parts: FormMass[], width: number, height: number) {
  if (!parts.length) return null
  let x0 = width
  let y0 = height
  let x1 = 0
  let y1 = 0
  for (const part of parts) {
    x0 = Math.min(x0, Math.floor(part.x))
    y0 = Math.min(y0, Math.floor(part.y))
    x1 = Math.max(x1, Math.ceil(part.x + part.w))
    y1 = Math.max(y1, Math.ceil(part.y + part.h))
  }
  const pad = Math.ceil(Math.max(18, (x1 - x0) * 0.12, (y1 - y0) * 0.12))
  return {
    x0: Math.max(0, x0 - pad),
    y0: Math.max(0, y0 - pad),
    x1: Math.min(width, x1 + pad),
    y1: Math.min(height, y1 + pad),
  }
}
