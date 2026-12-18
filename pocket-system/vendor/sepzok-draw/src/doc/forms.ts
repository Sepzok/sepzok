import { flattenLayerToRaster, writeLayerRgba } from './ops.ts'
import { rasterizeLayer } from './raster.ts'
import type { SubjectForm } from './materials.ts'
import type { DrawDoc, SubjectAdjust, SubjectPartRef } from './types.ts'

export const DEFAULT_SUBJECT_ADJUST: SubjectAdjust = {
  organic: 0.35,
  stemDx: 0,
  stemDy: 0,
  leafDx: 0,
  leafDy: 0,
}

export const CALM_ORGANIC = 0.12

export type FormMass = {
  name: string
  x: number
  y: number
  w: number
  h: number
  shape: 'ellipse' | 'plane'
  direction?: number
  kind: 'body' | 'dent' | 'stem' | 'leaf' | 'neck' | 'shoulder' | 'mouth'
  organic?: number
}

export type FormRecipe = {
  form: SubjectForm
  parts: FormMass[]
  bodies: FormMass[]
  extras: FormMass[]
}

export type MassSample = {
  coverage: number
  d2: number
  nx: number
  ny: number
  nz: number
}

export function normalizeAdjust(adjust?: Partial<SubjectAdjust> | null): SubjectAdjust {
  return {
    organic: clamp01(adjust?.organic ?? DEFAULT_SUBJECT_ADJUST.organic),
    stemDx: adjust?.stemDx ?? 0,
    stemDy: adjust?.stemDy ?? 0,
    leafDx: adjust?.leafDx ?? 0,
    leafDy: adjust?.leafDy ?? 0,
  }
}

export function namedSubjectParts(recipe: FormRecipe): SubjectPartRef[] {
  const out: SubjectPartRef[] = []
  if (recipe.bodies.some((part) => part.kind === 'body')) {
    const main = recipe.bodies.find((part) => part.name === '果' || part.name === '体' || part.name === '下') || recipe.bodies[0]
    out.push({ id: 'body', kind: 'body', name: main?.name || '体' })
  }
  for (const part of recipe.extras) {
    if (part.kind === 'dent' || part.kind === 'stem' || part.kind === 'leaf') {
      if (!out.some((row) => row.id === part.kind)) out.push({ id: part.kind, kind: part.kind, name: part.name })
    }
  }
  return out
}

export function formRecipe(
  form: SubjectForm,
  box: { x: number; y: number; w: number; h: number },
  lightAngle: number,
  adjust?: Partial<SubjectAdjust> | null,
): FormRecipe {
  const { x, y, w, h } = box
  const adj = normalizeAdjust(adjust)
  if (form === 'blob') {
    const body: FormMass = clampMass({
      name: '体',
      x,
      y,
      w,
      h,
      shape: 'ellipse',
      kind: 'body',
      organic: adj.organic,
    })
    return { form, parts: [body], bodies: [body], extras: [] }
  }
  if (form === 'apple') {
    const body: FormMass = {
      name: '果',
      x: x + w * 0.04,
      y: y + h * 0.12,
      w: w * 0.92,
      h: h * 0.84,
      shape: 'ellipse',
      kind: 'body',
      organic: adj.organic,
    }
    const left: FormMass = {
      name: '左瓣',
      x: x + w * 0.06,
      y: y + h * 0.22,
      w: w * 0.46,
      h: h * 0.6,
      shape: 'ellipse',
      kind: 'body',
      organic: adj.organic,
    }
    const right: FormMass = {
      name: '右瓣',
      x: x + w * 0.48,
      y: y + h * 0.24,
      w: w * 0.46,
      h: h * 0.58,
      shape: 'ellipse',
      kind: 'body',
      organic: adj.organic,
    }
    const dent: FormMass = {
      name: '顶凹',
      x: x + w * 0.36,
      y: y + h * 0.13,
      w: w * 0.28,
      h: h * 0.16,
      shape: 'ellipse',
      kind: 'dent',
    }
    const stemH = h * 0.28
    const stemW = w * 0.11
    const dentCx = dent.x + dent.w / 2
    const dentCy = dent.y + dent.h / 2
    const stem: FormMass = {
      name: '蒂',
      x: dentCx + adj.stemDx - stemW / 2,
      y: dentCy + adj.stemDy - stemH * 1.02,
      w: stemW,
      h: stemH,
      shape: 'ellipse',
      direction: 92,
      kind: 'stem',
    }
    const leafW = w * 0.26
    const leafH = h * 0.13
    const ang = (18 * Math.PI) / 180
    const attach = stemPointAt(stem, 0.35)
    const cx = attach.x + adj.leafDx + (leafW / 2) * Math.cos(ang)
    const cy = attach.y + adj.leafDy + (leafW / 2) * Math.sin(ang)
    const leaf: FormMass = {
      name: '叶',
      x: cx - leafW / 2,
      y: cy - leafH / 2,
      w: leafW,
      h: leafH,
      shape: 'ellipse',
      direction: 18,
      kind: 'leaf',
    }
    return packForm(form, [body, left, right], [dent, stem, leaf])
  }
  if (form === 'pear') {
    const upper: FormMass = {
      name: '上',
      x: x + w * 0.22,
      y: y,
      w: w * 0.56,
      h: h * 0.48,
      shape: 'ellipse',
      kind: 'body',
      organic: adj.organic,
    }
    const lower: FormMass = {
      name: '下',
      x,
      y: y + h * 0.32,
      w,
      h: h * 0.66,
      shape: 'ellipse',
      kind: 'body',
      organic: adj.organic,
    }
    const stemH = h * 0.16
    const stemW = w * 0.08
    const stem: FormMass = {
      name: '蒂',
      x: x + w * 0.46 + adj.stemDx,
      y: y - stemH * 0.35 + adj.stemDy,
      w: stemW,
      h: stemH,
      shape: 'plane',
      direction: 90,
      kind: 'stem',
    }
    return packForm(form, [lower, upper], [stem])
  }
  const body: FormMass = {
    name: '瓶身',
    x: x + w * 0.08,
    y: y + h * 0.36,
    w: w * 0.84,
    h: h * 0.62,
    shape: 'ellipse',
    kind: 'body',
    organic: adj.organic,
  }
  const shoulder: FormMass = {
    name: '肩',
    x: x + w * 0.18,
    y: y + h * 0.24,
    w: w * 0.64,
    h: h * 0.2,
    shape: 'plane',
    direction: 0,
    kind: 'shoulder',
  }
  const neck: FormMass = {
    name: '颈',
    x: x + w * 0.38,
    y: y + h * 0.06,
    w: w * 0.24,
    h: h * 0.28,
    shape: 'plane',
    direction: 90,
    kind: 'neck',
  }
  const mouth: FormMass = {
    name: '口',
    x: x + w * 0.34,
    y: y,
    w: w * 0.32,
    h: h * 0.08,
    shape: 'plane',
    direction: 0,
    kind: 'mouth',
  }
  return packForm(form, [body, shoulder], [neck, mouth])
}

function packForm(form: SubjectForm, bodies: FormMass[], extras: FormMass[]): FormRecipe {
  const nextBodies = bodies.map(clampMass)
  const nextExtras = extras.map(clampMass)
  return { form, parts: [...nextBodies, ...nextExtras], bodies: nextBodies, extras: nextExtras }
}

function clampMass(part: FormMass): FormMass {
  return { ...part, w: Math.max(8, part.w), h: Math.max(8, part.h) }
}

export function sampleMass(px: number, py: number, mass: FormMass, lightAngle = 225): MassSample | null {
  if (mass.shape === 'plane') return samplePlane(px, py, mass)
  if (mass.kind === 'stem') return sampleStem(px, py, mass, lightAngle)
  if (mass.kind === 'leaf') return sampleLeaf(px, py, mass, lightAngle)
  if (mass.kind === 'dent') return sampleDent(px, py, mass)
  return sampleOrganicEllipse(px, py, mass, lightAngle)
}

export function massCoverage(px: number, py: number, mass: FormMass, lightAngle = 225): number {
  return sampleMass(px, py, mass, lightAngle)?.coverage ?? 0
}

export function pointInMass(px: number, py: number, mass: FormMass): boolean {
  return massCoverage(px, py, mass) > 0.02
}

export function pointInAnyMass(px: number, py: number, parts: FormMass[]): boolean {
  return parts.some((part) => pointInMass(px, py, part))
}

export function massesOverlap(guest: FormMass, hosts: FormMass[], lightAngle = 225): boolean {
  const x0 = Math.floor(Math.min(guest.x, ...hosts.map((h) => h.x)))
  const y0 = Math.floor(Math.min(guest.y, ...hosts.map((h) => h.y)))
  const x1 = Math.ceil(Math.max(guest.x + guest.w, ...hosts.map((h) => h.x + h.w)))
  const y1 = Math.ceil(Math.max(guest.y + guest.h, ...hosts.map((h) => h.y + h.h)))
  for (let py = y0; py <= y1; py += 2) {
    for (let px = x0; px <= x1; px += 2) {
      if (massCoverage(px, py, guest, lightAngle) < 0.12) continue
      if (hosts.some((host) => massCoverage(px, py, host, lightAngle) > 0.12)) return true
    }
  }
  return false
}

export function stemPointAt(mass: FormMass, t: number): { x: number; y: number } {
  const path = stemPath(mass)
  return quadAt(path.base, path.ctrl, path.tip, clamp01(t))
}

export function clipLayerToSilhouette(
  doc: DrawDoc,
  layerId: string,
  parts: FormMass[],
  lightAngle = 225,
): DrawDoc {
  const flat = flattenLayerToRaster(doc, layerId)
  const layer = flat.layers.find((l) => l.id === layerId)
  if (!layer) throw new Error('没有选中的图层')
  const rgba = rasterizeLayer(flat, layer)
  for (let py = 0; py < flat.height; py += 1) {
    for (let px = 0; px < flat.width; px += 1) {
      let cover = 0
      for (const host of parts) {
        if (host.kind === 'dent') continue
        cover = Math.max(cover, massCoverage(px, py, host, lightAngle))
      }
      const i = (py * flat.width + px) * 4 + 3
      if (cover <= 0) rgba[i] = 0
      else if (cover < 1) rgba[i] = Math.round(rgba[i]! * cover)
    }
  }
  return writeLayerRgba(flat, rgba, layer.id)
}

function sampleOrganicEllipse(px: number, py: number, mass: FormMass, lightAngle: number): MassSample | null {
  const cx = mass.x + mass.w / 2
  const cy = mass.y + mass.h / 2
  const hx = Math.max(1, mass.w / 2)
  const hy = Math.max(1, mass.h / 2)
  const nx = (px + 0.5 - cx) / hx
  const ny = (py + 0.5 - cy) / hy
  const theta = Math.atan2(ny, nx)
  const scale = organicScale(mass, theta, ny)
  const d2 = (nx * nx + ny * ny) / (scale * scale)
  const pixelR = Math.min(hx, hy) * scale
  const cover = coverageFromD2(d2, pixelR, aaWidth(mass, nx, ny, lightAngle))
  if (cover <= 0) return null
  const inv = 1 / scale
  const zx = nx * inv
  const zy = ny * inv
  const zz = Math.sqrt(Math.max(0, 1 - Math.min(1, d2)))
  const n = norm3(zx, zy, zz)
  return { coverage: cover, d2: Math.min(1, d2), nx: n[0], ny: n[1], nz: n[2] }
}

function organicScale(mass: FormMass, theta: number, ny: number): number {
  let s = 1
  if (mass.kind === 'body') {
    const amp = mass.organic ?? DEFAULT_SUBJECT_ADJUST.organic
    s += amp * 0.09 * Math.sin(2 * theta + 0.28) + amp * 0.034 * Math.sin(3 * theta + 0.9)
    if (mass.name.includes('果') || mass.name.includes('瓣')) {
      const cleft = Math.exp(-Math.pow((theta + Math.PI / 2) / 0.55, 2))
      if (ny < -0.35) s *= 1 - 0.07 * amp * cleft * Math.min(1, (-0.35 - ny) / 0.45)
      if (ny > 0.62) s *= 1 - 0.04 * amp * ((ny - 0.62) / 0.38)
    }
  }
  return s
}

function sampleDent(px: number, py: number, mass: FormMass): MassSample | null {
  const cx = mass.x + mass.w / 2
  const cy = mass.y + mass.h / 2
  const hx = Math.max(1, mass.w / 2)
  const hy = Math.max(1, mass.h / 2)
  const nx = (px + 0.5 - cx) / hx
  const ny = (py + 0.5 - cy) / hy
  const d2 = nx * nx + ny * ny
  const cover = Math.exp(-d2 * 1.55) * 0.9
  if (cover < 0.02) return null
  const n = norm3(nx * 0.72, ny * 0.42 + 0.55, 0.32)
  return { coverage: cover, d2: Math.min(1, d2), nx: n[0], ny: n[1], nz: n[2] }
}

function stemPath(mass: FormMass) {
  const hx = Math.max(1, mass.w / 2)
  const cx = mass.x + mass.w / 2
  return {
    base: { x: cx, y: mass.y + mass.h * 1.02 },
    tip: { x: cx + hx * 0.28, y: mass.y + mass.h * 0.04 },
    ctrl: { x: cx - hx * 0.35, y: mass.y + mass.h * 0.52 },
  }
}

function sampleStem(px: number, py: number, mass: FormMass, lightAngle: number): MassSample | null {
  const hx = Math.max(1, mass.w / 2)
  const path = stemPath(mass)
  const hit = closestOnQuad({ x: px + 0.5, y: py + 0.5 }, path.base, path.ctrl, path.tip)
  const radius = Math.max(
    2.6,
    lerp(hx * 1.08, hx * 0.48, hit.t * hit.t * (3 - 2 * hit.t)) * (1 + 0.04 * Math.sin(hit.t * Math.PI * 2.2)),
  )
  const signed = hit.dist - radius
  const aa = aaWidth(mass, 0, -1, lightAngle)
  const cover = smooth01(-signed / aa)
  if (cover <= 0) return null
  const nx = hit.dist > 0.001 ? (px + 0.5 - hit.x) / hit.dist : 0
  const ny = hit.dist > 0.001 ? (py + 0.5 - hit.y) / hit.dist : -1
  const n = norm3(nx * 0.72, ny * 0.72, 0.64)
  return { coverage: cover, d2: clamp01((hit.dist / Math.max(0.5, radius)) ** 2), nx: n[0], ny: n[1], nz: n[2] }
}

function sampleLeaf(px: number, py: number, mass: FormMass, lightAngle: number): MassSample | null {
  const cx = mass.x + mass.w / 2
  const cy = mass.y + mass.h / 2
  const hx = Math.max(1, mass.w / 2)
  const hy = Math.max(1, mass.h / 2)
  const ang = ((mass.direction ?? 22) * Math.PI) / 180
  const dx = px + 0.5 - cx
  const dy = py + 0.5 - cy
  const u = (dx * Math.cos(-ang) - dy * Math.sin(-ang)) / hx
  const v0 = (dx * Math.sin(-ang) + dy * Math.cos(-ang)) / hy
  const v = v0 - 0.05 * Math.max(0, 1 - u * u)
  const along = (u + 1) / 2
  if (along < -0.08 || along > 1.12) return null
  const half = Math.max(0.34, 0.92 - 0.48 * Math.max(0, along - 0.18))
  const end = along < 0 ? -along : along > 1 ? along - 1 : 0
  const d2 = (v / half) ** 2 + end * end * 10
  const pixelR = Math.min(hx, hy * half)
  const cover = coverageFromD2(d2, pixelR, aaWidth(mass, u, v, lightAngle))
  if (cover <= 0) return null
  const n = norm3(u, v, Math.sqrt(Math.max(0, 1 - Math.min(1, d2))))
  return { coverage: cover, d2: Math.min(1, d2), nx: n[0], ny: n[1], nz: n[2] }
}

function samplePlane(px: number, py: number, mass: FormMass): MassSample | null {
  const cx = mass.x + mass.w / 2
  const cy = mass.y + mass.h / 2
  const hx = Math.max(1, mass.w / 2)
  const hy = Math.max(1, mass.h / 2)
  const angle = ((mass.direction ?? 0) * Math.PI) / 180
  if (!pointInPlane(px, py, cx, cy, hx, hy, angle)) return null
  const tilt = angle
  const n = norm3(Math.cos(tilt) * 0.25, Math.sin(tilt) * 0.25, 0.94)
  return { coverage: 1, d2: 0.4, nx: n[0], ny: n[1], nz: n[2] }
}

function coverageFromD2(d2: number, pixelR: number, aa: number): number {
  if (d2 >= 1.35) return 0
  const distIn = (1 - Math.sqrt(Math.max(0, d2))) * pixelR
  return smooth01(distIn / Math.max(0.8, aa))
}

function aaWidth(mass: FormMass, nx: number, ny: number, lightAngle: number): number {
  const r = Math.min(Math.max(1, mass.w / 2), Math.max(1, mass.h / 2))
  const rad = (lightAngle * Math.PI) / 180
  const proj = nx * Math.cos(rad) + ny * Math.sin(rad)
  let aa = Math.max(3.2, r * 0.042)
  if (mass.kind === 'dent') aa = Math.max(14, r * 0.42)
  else if (mass.kind === 'leaf') aa = Math.max(5.2, r * 0.14)
  else if (mass.kind === 'stem') aa = Math.max(4.4, r * 0.32)
  if (proj < -0.18) aa += Math.max(0.8, r * 0.008)
  if (proj > 0.12) aa *= 0.88
  if (mass.kind === 'body' && ny > 0.58) aa = Math.min(aa, Math.max(2.2, r * 0.02))
  if (mass.kind === 'body' && ny < -0.35) aa = Math.min(aa, Math.max(2.4, r * 0.016))
  return Math.max(1.8, aa)
}

function closestOnQuad(
  p: { x: number; y: number },
  a: { x: number; y: number },
  c: { x: number; y: number },
  b: { x: number; y: number },
) {
  let bestT = 0
  let bestX = a.x
  let bestY = a.y
  let bestD = Number.POSITIVE_INFINITY
  const steps = 28
  let prev = quadAt(a, c, b, 0)
  for (let i = 1; i <= steps; i += 1) {
    const t1 = i / steps
    const next = quadAt(a, c, b, t1)
    const hit = closestOnSegment(p, prev, next)
    if (hit.dist < bestD) {
      bestD = hit.dist
      bestT = (i - 1) / steps + hit.u / steps
      bestX = hit.x
      bestY = hit.y
    }
    prev = next
  }
  return { t: clamp01(bestT), x: bestX, y: bestY, dist: bestD }
}

function quadAt(
  a: { x: number; y: number },
  c: { x: number; y: number },
  b: { x: number; y: number },
  t: number,
) {
  const mt = 1 - t
  return {
    x: mt * mt * a.x + 2 * mt * t * c.x + t * t * b.x,
    y: mt * mt * a.y + 2 * mt * t * c.y + t * t * b.y,
  }
}

function closestOnSegment(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const u = len2 < 1e-8 ? 0 : clamp01(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)
  const x = a.x + dx * u
  const y = a.y + dy * u
  return { u, x, y, dist: Math.hypot(p.x - x, p.y - y) }
}

function pointInPlane(
  px: number,
  py: number,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  angle: number,
): boolean {
  const ca = Math.cos(-angle)
  const sa = Math.sin(-angle)
  const dx = px + 0.5 - cx
  const dy = py + 0.5 - cy
  const lx = dx * ca - dy * sa
  const ly = dx * sa + dy * ca
  const corner = Math.min(hx, hy) * 0.35
  const ix = Math.max(0, hx - corner)
  const iy = Math.max(0, hy - corner)
  const ox = Math.max(Math.abs(lx) - ix, 0)
  const oy = Math.max(Math.abs(ly) - iy, 0)
  return ox * ox + oy * oy <= corner * corner + 0.25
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

function smooth01(n: number): number {
  const t = clamp01(n)
  return t * t * (3 - 2 * t)
}
