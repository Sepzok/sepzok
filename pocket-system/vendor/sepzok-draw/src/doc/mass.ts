import { clamp01, paintStroke, type StrokePoint } from './brush.ts'
import { flattenLayerToRaster, writeLayerRgba } from './ops.ts'
import { brushFromPreset } from './presets.ts'
import { blend, parseColor, rasterizeLayer } from './raster.ts'
import type { DrawDoc } from './types.ts'

export type MassRole = 'ground' | 'local' | 'shadow' | 'light'

export type MassPaint = {
  x: number
  y: number
  w: number
  h: number
  color: string
  role?: MassRole
  layerId?: string
  direction?: number
  preset?: string
  wet?: number
  shape?: 'ellipse' | 'plane'
}

const MAX_CHORDS = 72

export function paintMassOnLayer(doc: DrawDoc, mass: MassPaint): DrawDoc {
  if (!Number.isFinite(mass.w) || !Number.isFinite(mass.h) || mass.w < 4 || mass.h < 4) {
    throw new Error('铺色范围太小')
  }
  const coverage = new Uint8ClampedArray(doc.width * doc.height * 4)
  paintMassCoverage(coverage, doc.width, doc.height, mass)
  const flat = flattenLayerToRaster(doc, mass.layerId)
  const layer = flat.layers.find((l) => l.id === (mass.layerId || flat.selectedLayerId))
  if (!layer) throw new Error('没有选中的图层')
  const rgba = rasterizeLayer(flat, layer)
  const oil = brushFromPreset(mass.preset || 'oil')
  wetComposite(rgba, coverage, mass.wet ?? oil.wet ?? 0.42, oil.opacity ?? 1)
  return writeLayerRgba(flat, rgba, layer.id)
}

export function clipLayerToEllipse(
  doc: DrawDoc,
  layerId: string,
  x: number,
  y: number,
  w: number,
  h: number,
): DrawDoc {
  const flat = flattenLayerToRaster(doc, layerId)
  const layer = flat.layers.find((l) => l.id === layerId)
  if (!layer) throw new Error('没有选中的图层')
  const rgba = rasterizeLayer(flat, layer)
  clipCoverageToEllipse(rgba, flat.width, flat.height, x + w / 2, y + h / 2, w / 2, h / 2, 0.93)
  return writeLayerRgba(flat, rgba, layer.id)
}

export function wetComposite(
  dst: Uint8ClampedArray,
  coverage: Uint8ClampedArray,
  wet: number,
  opacity = 1,
) {
  const mix = clamp01(wet)
  const o = clamp01(opacity)
  const n = Math.min(dst.length, coverage.length)
  for (let i = 0; i < n; i += 4) {
    const a = coverage[i + 3]! * o
    if (a <= 0) continue
    let r = coverage[i]!
    let g = coverage[i + 1]!
    let b = coverage[i + 2]!
    if (mix > 0 && dst[i + 3]! > 0) {
      const w = mix * (dst[i + 3]! / 255)
      r = r * (1 - w) + dst[i]! * w
      g = g * (1 - w) + dst[i + 1]! * w
      b = b * (1 - w) + dst[i + 2]! * w
    }
    blend(dst, i, r, g, b, a)
  }
}

export function paintMassCoverage(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  mass: MassPaint,
) {
  const cx = mass.x + mass.w / 2
  const cy = mass.y + mass.h / 2
  const rx = Math.max(2, mass.w / 2)
  const ry = Math.max(2, mass.h / 2)
  const plane = mass.shape === 'plane'
  const dir = ((mass.direction ?? 35) * Math.PI) / 180
  const tx = Math.cos(dir)
  const ty = Math.sin(dir)
  const nx = -ty
  const ny = tx
  const half = plane ? Math.max(rx, ry) : Math.sqrt((rx * nx) ** 2 + (ry * ny) ** 2)
  const dense = mass.role === 'local' || mass.role === 'ground'
  const brushSize = Math.max(8, Math.min(96, Math.min(mass.w, mass.h) * (dense ? 0.22 : 0.28)))
  const spacing = brushSize * (dense ? 0.26 : 0.35)
  const chords = Math.max(3, Math.min(MAX_CHORDS, Math.ceil((2 * half) / spacing)))
  const rng = { s: geomSeed(mass) }
  const preset = mass.preset || 'oil'

  if (dense) {
    if (plane) underpaintPlane(buf, width, height, cx, cy, rx, ry, dir, mass.color, mass.role === 'ground' ? 0.72 : 0.94)
    else underpaintEllipse(buf, width, height, cx, cy, rx, ry, mass.color, mass.role === 'ground' ? 0.72 : 0.94)
  }

  for (let i = 0; i < chords; i += 1) {
    const t = chords === 1 ? 0 : (i / (chords - 1)) * 2 - 1
    const ox = cx + nx * t * half
    const oy = cy + ny * t * half
    const hit = plane
      ? planeChord(cx, cy, rx, ry, ox, oy, tx, ty, dir)
      : ellipseChord(cx, cy, rx, ry, ox, oy, tx, ty)
    if (!hit) continue
    const len = Math.hypot(hit.x2 - hit.x1, hit.y2 - hit.y1)
    if (len < brushSize * (dense ? 0.28 : 0.45)) continue
    const trim = (dense ? 0.03 : 0.08) + nextUnit(rng) * (dense ? 0.06 : 0.12)
    const x1 = hit.x1 + (hit.x2 - hit.x1) * trim
    const y1 = hit.y1 + (hit.y2 - hit.y1) * trim
    const x2 = hit.x2 - (hit.x2 - hit.x1) * trim
    const y2 = hit.y2 - (hit.y2 - hit.y1) * trim
    const steps = 4 + Math.floor(nextUnit(rng) * 5)
    const points: StrokePoint[] = []
    for (let s = 0; s < steps; s += 1) {
      const u = steps === 1 ? 0.5 : s / (steps - 1)
      points.push({
        x: x1 + (x2 - x1) * u,
        y: y1 + (y2 - y1) * u,
        pressure: 0.72 + nextUnit(rng) * 0.2,
      })
    }
    const color = tintColor(mass.color, mass.role || 'local', nextUnit(rng), nextUnit(rng))
    paintStroke(buf, width, height, points, {
      ...brushFromPreset(preset, { size: brushSize, color }),
      color,
      erase: false,
    })
  }
  if (plane) clipCoverageToPlane(buf, width, height, cx, cy, rx, ry, dir)
  else clipCoverageToEllipse(buf, width, height, cx, cy, rx, ry, dense ? 0.9 : 0.82)
}

function geomSeed(mass: MassPaint): number {
  return (
    (Math.imul(Math.round(mass.x * 10), 374761393) ^
      Math.imul(Math.round(mass.y * 10), 668265263) ^
      Math.imul(Math.round(mass.w * 10), 1274126177) ^
      Math.imul(Math.round(mass.h * 10), 1103515245) ^
      Math.imul(Math.round((mass.direction ?? 35) * 10), 1664525) ^
      (mass.shape === 'plane' ? 0x51ed270b : 0)) ||
    1
  )
}

function nextUnit(state: { s: number }): number {
  let x = state.s || 1
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  state.s = x | 0
  return ((x >>> 0) % 100000) / 100000
}

function ellipseChord(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  px: number,
  py: number,
  dx: number,
  dy: number,
): { x1: number; y1: number; x2: number; y2: number } | null {
  const ex = (px - cx) / rx
  const ey = (py - cy) / ry
  const fx = dx / rx
  const fy = dy / ry
  const a = fx * fx + fy * fy
  const b = 2 * (ex * fx + ey * fy)
  const c = ex * ex + ey * ey - 1
  const disc = b * b - 4 * a * c
  if (disc <= 0 || a < 1e-12) return null
  const s = Math.sqrt(disc)
  const u1 = (-b - s) / (2 * a)
  const u2 = (-b + s) / (2 * a)
  return {
    x1: px + u1 * dx,
    y1: py + u1 * dy,
    x2: px + u2 * dx,
    y2: py + u2 * dy,
  }
}

function planeChord(
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  px: number,
  py: number,
  dx: number,
  dy: number,
  angle: number,
): { x1: number; y1: number; x2: number; y2: number } | null {
  const ca = Math.cos(-angle)
  const sa = Math.sin(-angle)
  const lx = (px - cx) * ca - (py - cy) * sa
  const ly = (px - cx) * sa + (py - cy) * ca
  const fx = dx * ca - dy * sa
  const fy = dx * sa + dy * ca
  const ts: number[] = []
  if (Math.abs(fx) > 1e-8) {
    ts.push((-hx - lx) / fx)
    ts.push((hx - lx) / fx)
  }
  if (Math.abs(fy) > 1e-8) {
    ts.push((-hy - ly) / fy)
    ts.push((hy - ly) / fy)
  }
  const hits = ts.filter((t) => {
    const x = lx + fx * t
    const y = ly + fy * t
    return Math.abs(x) <= hx + 0.01 && Math.abs(y) <= hy + 0.01
  })
  if (hits.length < 2) return null
  hits.sort((a, b) => a - b)
  const a = hits[0]!
  const b = hits[hits.length - 1]!
  return {
    x1: px + a * dx,
    y1: py + a * dy,
    x2: px + b * dx,
    y2: py + b * dy,
  }
}

function underpaintPlane(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  angle: number,
  color: string,
  alpha: number,
) {
  const [r, g, b] = parseColor(color)
  const a = clamp01(alpha) * 255
  const pad = Math.ceil(Math.hypot(hx, hy) + 2)
  for (let py = Math.max(0, Math.floor(cy - pad)); py < Math.min(height, Math.ceil(cy + pad)); py += 1) {
    for (let px = Math.max(0, Math.floor(cx - pad)); px < Math.min(width, Math.ceil(cx + pad)); px += 1) {
      if (!pointInPlane(px, py, cx, cy, hx, hy, angle)) continue
      blend(buf, (py * width + px) * 4, r, g, b, a)
    }
  }
}

function clipCoverageToPlane(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  angle: number,
) {
  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      if (pointInPlane(px, py, cx, cy, hx, hy, angle)) continue
      buf[(py * width + px) * 4 + 3] = 0
    }
  }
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

function underpaintEllipse(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
) {
  const [r, g, b] = parseColor(color)
  const a = clamp01(alpha) * 255
  for (let py = Math.max(0, Math.floor(cy - ry)); py < Math.min(height, Math.ceil(cy + ry)); py += 1) {
    for (let px = Math.max(0, Math.floor(cx - rx)); px < Math.min(width, Math.ceil(cx + rx)); px += 1) {
      const nx = (px + 0.5 - cx) / rx
      const ny = (py + 0.5 - cy) / ry
      const d = nx * nx + ny * ny
      if (d >= 1) continue
      const edge = d > 0.86 ? ((1 - d) / 0.14) ** 2 : 1
      blend(buf, (py * width + px) * 4, r, g, b, a * edge)
    }
  }
}

function clipCoverageToEllipse(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fadeFrom = 0.82,
) {
  const fade = Math.max(0.5, Math.min(0.96, fadeFrom))
  const span = 1 - fade
  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      const nx = (px + 0.5 - cx) / rx
      const ny = (py + 0.5 - cy) / ry
      const radial = Math.sqrt(nx * nx + ny * ny)
      const pixelR = Math.min(rx, ry)
      const distIn = (1 - radial) * pixelR
      const aa = Math.max(2.2, pixelR * 0.03)
      const i = (py * width + px) * 4 + 3
      if (distIn <= -aa) {
        buf[i] = 0
        continue
      }
      if (distIn < aa) {
        const t = Math.max(0, Math.min(1, (distIn + aa) / (aa * 2)))
        const s = t * t * (3 - 2 * t)
        const inner = radial * radial > fade ? ((1 - radial * radial) / span) ** 2 : 1
        buf[i] = Math.round(buf[i]! * s * inner)
      }
    }
  }
}

function tintColor(input: string, role: MassRole, jh: number, jl: number): string {
  const [r, g, b] = parseColor(input)
  let [h, s, l] = rgbToHsl(r, g, b)
  h += (jh * 2 - 1) * 8
  if (h < 0) h += 360
  if (h >= 360) h -= 360
  if (role === 'shadow') l *= 0.72
  else if (role === 'light') l += (1 - l) * 0.22
  else if (role === 'ground') {
    s *= 0.75
    l *= 0.92
  }
  l = Math.max(0, Math.min(1, l + (jl * 2 - 1) * 0.04))
  s = Math.max(0, Math.min(1, s))
  const [nr, ng, nb] = hslToRgb(h, s, l)
  return `#${hex2(nr)}${hex2(ng)}${hex2(nb)}`
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rr = r / 255
  const gg = g / 255
  const bb = b / 255
  const max = Math.max(rr, gg, bb)
  const min = Math.min(rr, gg, bb)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rr) h = (gg - bb) / d + (gg < bb ? 6 : 0)
  else if (max === gg) h = (bb - rr) / d + 2
  else h = (rr - gg) / d + 4
  return [h * 60, s, l]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = h / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  let r = 0
  let g = 0
  let b = 0
  if (hp < 1) [r, g, b] = [c, x, 0]
  else if (hp < 2) [r, g, b] = [x, c, 0]
  else if (hp < 3) [r, g, b] = [0, c, x]
  else if (hp < 4) [r, g, b] = [0, x, c]
  else if (hp < 5) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const m = l - c / 2
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}

function hex2(n: number): string {
  return Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')
}
