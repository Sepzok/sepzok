import { blend, erase, parseColor } from './raster.ts'

export type BrushSettings = {
  /** 直径，像素 */
  size: number
  /** 0 全软，1 硬边 */
  hardness: number
  /** 整笔合成浓度 0–1 */
  opacity: number
  /** 每个 dab 流量 0–1 */
  flow?: number
  erase?: boolean
  color?: string
  /** dab 间距，相对当前半径 */
  spacing?: number
  /** 笔头转角，度 */
  angle?: number
  /** 椭圆扁度 0.2–1 */
  roundness?: number
  followDirection?: boolean
  /** 垂直路径散布，相对半径 */
  scatter?: number
  /** 笔头噪点 0–1 */
  texture?: number
  /** 边缘加重 0–1 */
  wetEdges?: number
  /** 与画布颜色混合 0–1 */
  wet?: number
  /** 笔头沾上画布色 0–1 */
  pickup?: number
  /** 路径平滑 0–1 */
  smoothing?: number
  /** 压感改半径，默认开 */
  sizePressure?: boolean
  opacityPressure?: boolean
  flowPressure?: boolean
  /** 压感最小直径比例 */
  minSize?: number
  /** 更快时放大（正）或缩小（负） */
  sizeVelocity?: number
  pixelSnap?: boolean
}

export type StrokePoint = {
  x: number
  y: number
  pressure: number
  t?: number
}

export type StrokePaintState = {
  untilNext: number
  rng: number
  started: boolean
  pr?: number
  pg?: number
  pb?: number
}

type TipStamp = {
  width: number
  height: number
  cx: number
  cy: number
  alpha: Uint8Array
}

const TIP_CACHE_LIMIT = 48
const tipKeys: string[] = []
const tipVals: TipStamp[] = []

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(1, n))
}

export function normalizePressure(raw: number, pointerType: string): number {
  if (pointerType === 'mouse' || !Number.isFinite(raw) || raw <= 0) return 0.85
  return clamp01(raw)
}

export function createStrokePaintState(origin?: StrokePoint): StrokePaintState {
  return { untilNext: 0, rng: seedFrom(origin), started: false }
}

export function smoothStrokePoints(points: StrokePoint[], amount: number): StrokePoint[] {
  const k = clamp01(amount)
  if (k <= 0 || points.length < 2) return points
  const mix = 1 - k
  const out: StrokePoint[] = [points[0]!]
  let x = points[0]!.x
  let y = points[0]!.y
  for (let i = 1; i < points.length; i += 1) {
    const p = points[i]!
    x += (p.x - x) * mix
    y += (p.y - y) * mix
    out.push({ ...p, x, y })
  }
  return out
}

export function nextSmoothedPoint(prev: StrokePoint, raw: StrokePoint, amount: number): StrokePoint {
  const k = clamp01(amount)
  if (k <= 0) return raw
  const mix = 1 - k
  return {
    ...raw,
    x: prev.x + (raw.x - prev.x) * mix,
    y: prev.y + (raw.y - prev.y) * mix,
  }
}

function seedFrom(p?: StrokePoint): number {
  if (!p) return 0x9e3779b9
  return (Math.imul(Math.round(p.x * 10), 374761393) ^ Math.imul(Math.round(p.y * 10), 668265263)) || 1
}

function nextUnit(state: StrokePaintState): number {
  let x = state.rng || 1
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  state.rng = x | 0
  return ((x >>> 0) % 100000) / 100000
}

function hash01(x: number, y: number, seed: number): number {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ (seed | 0)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n >>> 0) % 10000) / 10000
}

function spacingRatio(brush: BrushSettings): number {
  const n = brush.spacing ?? 0.28
  if (!Number.isFinite(n)) return 0.28
  return Math.max(0.04, Math.min(4, n))
}

function roundnessOf(brush: BrushSettings): number {
  const n = brush.roundness ?? 1
  if (!Number.isFinite(n)) return 1
  return Math.max(0.2, Math.min(1, n))
}

function flowOf(brush: BrushSettings, pressure: number): number {
  let flow = clamp01(brush.flow ?? 1)
  if (brush.flowPressure) flow *= clamp01(pressure)
  return flow
}

function radiusAt(brush: BrushSettings, point: StrokePoint, prev?: StrokePoint): number {
  let scale = brush.sizePressure === false ? 1 : Math.max(brush.minSize ?? 0.08, clamp01(point.pressure))
  if (prev && brush.sizeVelocity) {
    const dt = prev.t != null && point.t != null ? Math.max(1, point.t - prev.t) : 0
    if (dt > 0) {
      const n = Math.min(2, Math.max(0.25, Math.hypot(point.x - prev.x, point.y - prev.y) / dt / 1.2))
      scale *= 1 + brush.sizeVelocity * (n - 1)
    }
  }
  return Math.max(0.5, (brush.size / 2) * scale)
}

function dabAlphaFromNorm(distNorm: number, hardness: number): number {
  if (distNorm >= 1) return 0
  const inner = clamp01(hardness)
  if (distNorm <= inner) return 1
  const t = (distNorm - inner) / Math.max(0.0001, 1 - inner)
  return (1 - t) * (1 - t)
}

function tipKey(
  radius: number,
  hardness: number,
  roundness: number,
  angle: number,
  wetEdges: number,
): string {
  return [
    Math.round(radius * 2),
    Math.round(clamp01(hardness) * 20),
    Math.round(roundness * 20),
    Math.round(angle / 5) * 5,
    Math.round(clamp01(wetEdges) * 20),
  ].join(':')
}

function getTip(
  radius: number,
  hardness: number,
  roundness: number,
  angle: number,
  wetEdges: number,
): TipStamp {
  const qr = Math.round(radius * 2) / 2
  const qh = Math.round(clamp01(hardness) * 20) / 20
  const qn = Math.round(roundness * 20) / 20
  const qa = Math.round(angle / 5) * 5
  const qw = Math.round(clamp01(wetEdges) * 20) / 20
  const key = tipKey(qr, qh, qn, qa, qw)
  const hit = tipKeys.indexOf(key)
  if (hit >= 0) return tipVals[hit]!
  const tip = buildTip(qr, qh, qn, qa, qw)
  if (tipKeys.length >= TIP_CACHE_LIMIT) {
    tipKeys.shift()
    tipVals.shift()
  }
  tipKeys.push(key)
  tipVals.push(tip)
  return tip
}

function buildTip(
  radius: number,
  hardness: number,
  roundness: number,
  angleDeg: number,
  wetEdges: number,
): TipStamp {
  const rx = Math.max(0.5, radius)
  const ry = Math.max(0.5, radius * roundness)
  const rad = (angleDeg * Math.PI) / 180
  const c = Math.abs(Math.cos(rad))
  const s = Math.abs(Math.sin(rad))
  const pad = 2
  const bw = Math.ceil(rx * c + ry * s + pad)
  const bh = Math.ceil(rx * s + ry * c + pad)
  const width = Math.max(2, bw * 2)
  const height = Math.max(2, bh * 2)
  const cx = width / 2
  const cy = height / 2
  const alpha = new Uint8Array(width * height)
  const ca = Math.cos(rad)
  const sa = Math.sin(rad)
  const wet = clamp01(wetEdges)
  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      const dx = px + 0.5 - cx
      const dy = py + 0.5 - cy
      const lx = dx * ca + dy * sa
      const ly = -dx * sa + dy * ca
      const distNorm = Math.hypot(lx / rx, ly / ry)
      if (distNorm >= 1) continue
      let a = dabAlphaFromNorm(distNorm, hardness)
      if (wet > 0) a *= 1 - wet * 0.55 * (1 - distNorm)
      alpha[py * width + px] = Math.round(clamp01(a) * 255)
    }
  }
  return { width, height, cx, cy, alpha }
}

function stampTip(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  tip: TipStamp,
  cx: number,
  cy: number,
  r: number,
  g: number,
  b: number,
  flow255: number,
  texture: number,
  seed: number,
  wet: number,
  smear?: { src: Uint8ClampedArray; sw: number; sh: number; ox: number; oy: number; dx: number; dy: number },
) {
  const x0 = Math.max(0, Math.floor(cx - tip.cx))
  const y0 = Math.max(0, Math.floor(cy - tip.cy))
  const x1 = Math.min(width, Math.ceil(cx - tip.cx + tip.width))
  const y1 = Math.min(height, Math.ceil(cy - tip.cy + tip.height))
  const ox = cx - tip.cx
  const oy = cy - tip.cy
  const tex = clamp01(texture)
  const mix = clamp01(wet)
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      const tx = Math.floor(px + 0.5 - ox)
      const ty = Math.floor(py + 0.5 - oy)
      if (tx < 0 || ty < 0 || tx >= tip.width || ty >= tip.height) continue
      let a = (tip.alpha[ty * tip.width + tx]! / 255) * flow255
      if (tex > 0) a *= 1 - tex * 0.85 * hash01(px, py, seed)
      if (a <= 0) continue
      const i = (py * width + px) * 4
      let pr = r
      let pg = g
      let pb = b
      if (mix > 0 && smear) {
        const sampled = sampleRgba(
          smear.src,
          smear.sw,
          smear.sh,
          px - smear.ox - smear.dx,
          py - smear.oy - smear.dy,
        )
        if (sampled) {
          const s = mix * 0.72 * (sampled[3] / 255)
          pr = pr * (1 - s) + sampled[0] * s
          pg = pg * (1 - s) + sampled[1] * s
          pb = pb * (1 - s) + sampled[2] * s
        }
      } else if (mix > 0 && buf[i + 3]! > 0) {
        const w = mix * (buf[i + 3]! / 255)
        pr = pr * (1 - w) + buf[i]! * w
        pg = pg * (1 - w) + buf[i + 1]! * w
        pb = pb * (1 - w) + buf[i + 2]! * w
      }
      blend(buf, i, pr, pg, pb, a)
    }
  }
}

function snapshotAround(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  tip: TipStamp,
  pad: number,
) {
  const x0 = Math.max(0, Math.floor(cx - tip.cx - pad))
  const y0 = Math.max(0, Math.floor(cy - tip.cy - pad))
  const x1 = Math.min(width, Math.ceil(cx - tip.cx + tip.width + pad))
  const y1 = Math.min(height, Math.ceil(cy - tip.cy + tip.height + pad))
  const sw = Math.max(1, x1 - x0)
  const sh = Math.max(1, y1 - y0)
  const src = new Uint8ClampedArray(sw * sh * 4)
  for (let y = 0; y < sh; y += 1) {
    src.set(buf.subarray(((y0 + y) * width + x0) * 4, ((y0 + y) * width + x0 + sw) * 4), y * sw * 4)
  }
  return { src, sw, sh, ox: x0, oy: y0 }
}

function sampleRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
): [number, number, number, number] | null {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  if (ix < 0 || iy < 0 || ix >= width - 1 || iy >= height - 1) {
    if (ix < 0 || iy < 0 || ix >= width || iy >= height) return null
    const j = (iy * width + ix) * 4
    return [src[j]!, src[j + 1]!, src[j + 2]!, src[j + 3]!]
  }
  const fx = x - ix
  const fy = y - iy
  const i00 = (iy * width + ix) * 4
  const i10 = i00 + 4
  const i01 = i00 + width * 4
  const i11 = i01 + 4
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  return [
    mix(mix(src[i00]!, src[i10]!, fx), mix(src[i01]!, src[i11]!, fx), fy),
    mix(mix(src[i00 + 1]!, src[i10 + 1]!, fx), mix(src[i01 + 1]!, src[i11 + 1]!, fx), fy),
    mix(mix(src[i00 + 2]!, src[i10 + 2]!, fx), mix(src[i01 + 2]!, src[i11 + 2]!, fx), fy),
    mix(mix(src[i00 + 3]!, src[i10 + 3]!, fx), mix(src[i01 + 3]!, src[i11 + 3]!, fx), fy),
  ]
}

function stampDab(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  point: StrokePoint,
  brush: BrushSettings,
  state: StrokePaintState,
  prev?: StrokePoint,
) {
  let x = point.x
  let y = point.y
  if (brush.pixelSnap) {
    x = Math.round(x)
    y = Math.round(y)
  }
  const radius = radiusAt(brush, point, prev)
  const dir = prev ? Math.atan2(point.y - prev.y, point.x - prev.x) : 0
  if ((brush.scatter ?? 0) > 0) {
    const off = (nextUnit(state) * 2 - 1) * brush.scatter! * radius
    x += Math.cos(dir + Math.PI / 2) * off
    y += Math.sin(dir + Math.PI / 2) * off
  }
  const angle = (brush.angle ?? 0) + (brush.followDirection && prev ? (dir * 180) / Math.PI : 0)
  const tip = getTip(radius, brush.hardness, roundnessOf(brush), angle, brush.wetEdges ?? 0)
  const parsed = parseColor(brush.color || '#1a1a1a')
  if (state.pr == null) {
    state.pr = parsed[0]
    state.pg = parsed[1]
    state.pb = parsed[2]
  }
  const wet = brush.wet ?? 0
  const smearDist = radius * wet * 0.55
  const smear =
    wet > 0
      ? {
          ...snapshotAround(buf, width, height, x, y, tip, smearDist + 2),
          dx: Math.cos(dir) * smearDist,
          dy: Math.sin(dir) * smearDist,
        }
      : undefined
  stampTip(
    buf,
    width,
    height,
    tip,
    x,
    y,
    state.pr,
    state.pg!,
    state.pb!,
    flowOf(brush, point.pressure) * 255,
    brush.texture ?? 0,
    state.rng,
    wet,
    smear,
  )
  const pickup = clamp01(brush.pickup ?? 0)
  if (pickup > 0) {
    const ix = Math.max(0, Math.min(width - 1, Math.floor(x)))
    const iy = Math.max(0, Math.min(height - 1, Math.floor(y)))
    const i = (iy * width + ix) * 4
    if (buf[i + 3]! > 8) {
      state.pr = state.pr * (1 - pickup) + buf[i]! * pickup
      state.pg = state.pg! * (1 - pickup) + buf[i + 1]! * pickup
      state.pb = state.pb! * (1 - pickup) + buf[i + 2]! * pickup
    }
  }
}

export function stampBrush(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  brush: BrushSettings,
  pressure = 1,
) {
  const state = createStrokePaintState({ x: cx, y: cy, pressure })
  stampDab(buf, width, height, { x: cx, y: cy, pressure }, brush, state)
}

export function paintStroke(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  points: StrokePoint[],
  brush: BrushSettings,
  opts?: { skipFirst?: boolean; state?: StrokePaintState },
) {
  if (!points.length) return
  const state = opts?.state ?? createStrokePaintState(points[0])
  if (!state.started) {
    if (!opts?.skipFirst) stampDab(buf, width, height, points[0]!, brush, state)
    state.untilNext = Math.max(0.4, radiusAt(brush, points[0]!) * spacingRatio(brush))
    state.started = true
  }
  for (let i = 1; i < points.length; i += 1) {
    walkSegment(buf, width, height, points[i - 1]!, points[i]!, brush, state)
  }
}

function walkSegment(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  a: StrokePoint,
  b: StrokePoint,
  brush: BrushSettings,
  state: StrokePaintState,
) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const dist = Math.hypot(dx, dy)
  if (dist < 1e-8) return
  let pos = 0
  let until = state.untilNext
  while (pos + until <= dist + 1e-6) {
    pos += until
    const t = pos / dist
    const p: StrokePoint = {
      x: a.x + dx * t,
      y: a.y + dy * t,
      pressure: a.pressure + (b.pressure - a.pressure) * t,
      t: a.t != null && b.t != null ? a.t + (b.t - a.t) * t : b.t,
    }
    stampDab(buf, width, height, p, brush, state, a)
    until = Math.max(0.4, radiusAt(brush, p, a) * spacingRatio(brush))
  }
  state.untilNext = until - (dist - pos)
}

export function compositeStroke(
  dst: Uint8ClampedArray,
  coverage: Uint8ClampedArray,
  opacity: number,
  opts?: { erase?: boolean },
) {
  const o = clamp01(opacity)
  const n = Math.min(dst.length, coverage.length)
  for (let i = 0; i < n; i += 4) {
    const a = coverage[i + 3]! * o
    if (a <= 0) continue
    if (opts?.erase) erase(dst, i, a)
    else blend(dst, i, coverage[i]!, coverage[i + 1]!, coverage[i + 2]!, a)
  }
}
