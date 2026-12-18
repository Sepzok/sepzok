import { type FormMass, formRecipe, massesOverlap, pointInAnyMass } from './forms.ts'
import { paintMassOnLayer } from './mass.ts'
import { type MaterialColors, shiftHex, towardWhite } from './materials.ts'
import { flattenLayerToRaster, paintStrokeOnLayer, writeLayerRgba } from './ops.ts'
import { parseColor, rasterizeLayer } from './raster.ts'
import type { DrawDoc, SubjectState } from './types.ts'

export type RefineAction =
  | 'highlight_smaller'
  | 'highlight_brighter'
  | 'darken_shadow'
  | 'tighten_edge'
  | 'lift_light'
  | 'accent_stronger'
  | 'wet_blend'

export const REFINE_ACTIONS: RefineAction[] = [
  'highlight_smaller',
  'highlight_brighter',
  'darken_shadow',
  'tighten_edge',
  'lift_light',
  'accent_stronger',
  'wet_blend',
]

export type SubjectSession = {
  layerId: string
  box: { x: number; y: number; w: number; h: number }
  lightAngle: number
  colors: MaterialColors
  silhouette: FormMass[]
  measure: FormMass[]
}

export type SubjectMetrics = {
  darkMean: number
  lightMean: number
  highlightPeak: number
  highlightShare: number
  fillRatio: number
  edgeContrast: number
}

let lastSession: SubjectSession | null = null

export function setSubjectSession(session: SubjectSession | null) {
  lastSession = session
}

export function requireSubjectSession(doc?: DrawDoc): SubjectSession {
  if (doc?.subject) {
    const session = sessionFromState(doc.subject)
    setSubjectSession(session)
    return session
  }
  if (lastSession) return lastSession
  throw new Error('还没有铺过物体')
}

export function sessionFromState(state: SubjectState, recipe = formRecipe(state.form, state.box, state.lightAngle, state.adjust)): SubjectSession {
  return {
    layerId: state.layerId,
    box: state.box,
    lightAngle: state.lightAngle,
    colors: state.colors,
    silhouette: recipe.parts,
    measure: recipe.bodies,
  }
}

export function parseRefineAction(raw: unknown): RefineAction {
  if (typeof raw === 'string' && (REFINE_ACTIONS as string[]).includes(raw)) return raw as RefineAction
  throw new Error('动作无效')
}

export function lumaAt(buf: Uint8ClampedArray, w: number, x: number, y: number): number {
  const i = (y * w + x) * 4
  return (buf[i]! * 3 + buf[i + 1]! * 6 + buf[i + 2]!) / 10
}

export function measureSubject(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  silhouette: FormMass[],
  lightAngle: number,
  box?: { x: number; y: number; w: number; h: number },
): SubjectMetrics {
  const rad = (lightAngle * Math.PI) / 180
  const lx = Math.cos(rad)
  const ly = Math.sin(rad)
  const cx = box ? box.x + box.w / 2 : width / 2
  const cy = box ? box.y + box.h / 2 : height / 2
  const side = Math.max(6, (box ? Math.min(box.w, box.h) : Math.min(width, height)) * 0.12)
  let darkSum = 0
  let darkN = 0
  let lightSum = 0
  let lightN = 0
  let inside = 0
  let filled = 0
  let hiN = 0
  let peak = 0
  let edgeOut = 0
  let edgeIn = 0
  let edgeN = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const on = pointInAnyMass(x, y, silhouette)
      const a = rgba[(y * width + x) * 4 + 3]!
      if (on) {
        inside += 1
        if (a > 20) {
          filled += 1
          const luma = lumaAt(rgba, width, x, y)
          peak = Math.max(peak, luma)
          const proj = (x - cx) * lx + (y - cy) * ly
          if (proj < -side) {
            darkSum += luma
            darkN += 1
          } else if (proj > side) {
            lightSum += luma
            lightN += 1
          }
        }
      }
    }
  }
  const lightMean = lightN ? lightSum / lightN : 0
  const darkMean = darkN ? darkSum / darkN : 0
  const hiCut = Math.max(lightMean * 1.12, darkMean + 8)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!pointInAnyMass(x, y, silhouette)) continue
      const a = rgba[(y * width + x) * 4 + 3]!
      if (a <= 20) continue
      if (lumaAt(rgba, width, x, y) >= hiCut) hiN += 1
    }
  }
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const here = pointInAnyMass(x, y, silhouette)
      const left = pointInAnyMass(x - 1, y, silhouette)
      if (here === left) continue
      const inner = here ? { x, y } : { x: x - 1, y }
      const outer = here ? { x: x - 1, y } : { x, y }
      const ia = rgba[(inner.y * width + inner.x) * 4 + 3]!
      if (ia <= 20) continue
      edgeIn += lumaAt(rgba, width, inner.x, inner.y)
      edgeOut += lumaAt(rgba, width, outer.x, outer.y)
      edgeN += 1
    }
  }
  return {
    darkMean,
    lightMean,
    highlightPeak: peak,
    highlightShare: filled ? hiN / filled : 0,
    fillRatio: inside ? filled / inside : 0,
    edgeContrast: edgeN ? Math.abs(edgeIn / edgeN - edgeOut / edgeN) : 0,
  }
}

export function subjectHints(
  metrics: SubjectMetrics,
  autoFixes: RefineAction[] = [],
  session?: SubjectSession | null,
): string[] {
  const out: string[] = []
  if (metrics.edgeContrast === 0) out.push('edgeContrast=0：不要 tighten_edge，会画出脏轮廓')
  else if (metrics.edgeContrast < 12) out.push('边对比弱：可用 tighten_edge')
  if (metrics.highlightShare > 0.12) out.push('高光偏大：用 highlight_smaller，不要再铺白块')
  if (metrics.lightMean > 0 && metrics.darkMean >= metrics.lightMean * 0.88) {
    out.push('明暗不够：用 darken_shadow')
  }
  if (session) {
    const stems = session.silhouette.filter((part) => part.kind === 'stem')
    const leaves = session.silhouette.filter((part) => part.kind === 'leaf')
    const angle = session.lightAngle
    if (stems[0] && !massesOverlap(stems[0], session.measure, angle)) {
      out.push('蒂没接上：用 adjust_subject part=stem op=attach，不要 tighten_edge')
    }
    if (leaves[0] && stems[0] && !massesOverlap(leaves[0], stems, angle)) {
      out.push('叶子没接上：用 adjust_subject part=leaf op=attach')
    }
  }
  if (autoFixes.length) out.push(`已自动做过 ${autoFixes.join('、')}，不要重复`)
  out.push('不要 mass_paint 叠明暗，不要 stroke_paint 白粉笔点，不要 wet_blend 补纹理')
  return out
}

export function pickAutoFixes(metrics: SubjectMetrics): RefineAction[] {
  const out: RefineAction[] = []
  if (metrics.lightMean > 0 && metrics.darkMean >= metrics.lightMean * 0.88) out.push('darken_shadow')
  if (metrics.edgeContrast > 0 && metrics.edgeContrast < 12) out.push('tighten_edge')
  return out.slice(0, 2)
}

export function refineSubjectOnDoc(doc: DrawDoc, action: RefineAction, session = requireSubjectSession()): DrawDoc {
  const { box, lightAngle, colors, layerId } = session
  const rad = (lightAngle * Math.PI) / 180
  const lx = Math.cos(rad)
  const ly = Math.sin(rad)
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  if (action === 'highlight_smaller') {
    return coverBrightPixels(doc, session, 0.55)
  }
  if (action === 'highlight_brighter') {
    return paintMassOnLayer(doc, {
      x: cx + lx * box.w * 0.18 - box.w * 0.04,
      y: cy + ly * box.h * 0.14 - box.h * 0.03,
      w: Math.max(8, box.w * 0.08),
      h: Math.max(8, box.h * 0.06),
      color: colors.spec,
      role: 'light',
      direction: lightAngle,
      layerId,
      wet: 0.04,
    })
  }
  if (action === 'darken_shadow') {
    return paintMassOnLayer(doc, {
      x: box.x + box.w * (0.2 - lx * 0.12),
      y: box.y + box.h * (0.22 - ly * 0.08),
      w: box.w * 0.58,
      h: box.h * 0.6,
      color: colors.shadow,
      role: 'shadow',
      direction: lightAngle + 150,
      layerId,
      wet: 0.38,
    })
  }
  if (action === 'tighten_edge') {
    return paintStrokeOnLayer(
      doc,
      ellipseArc(cx, cy, box.w * 0.42, box.h * 0.42, -lx, -ly, 1.2, 9),
      {
        size: Math.max(4, box.w * 0.028),
        hardness: 0.78,
        opacity: 0.8,
        flow: 0.6,
        spacing: 0.22,
        wet: 0.22,
        pickup: 0.1,
        color: shiftHex(colors.shadow, -0.1, 0.04),
      },
      layerId,
    )
  }
  if (action === 'lift_light') {
    return paintMassOnLayer(doc, {
      x: box.x + box.w * (0.08 + lx * 0.1),
      y: box.y + box.h * (0.08 + ly * 0.08),
      w: box.w * 0.42,
      h: box.h * 0.36,
      color: colors.light,
      role: 'light',
      direction: lightAngle + 12,
      layerId,
      wet: 0.24,
    })
  }
  if (action === 'accent_stronger') {
    return paintMassOnLayer(doc, {
      x: cx - box.w * 0.05,
      y: box.y,
      w: box.w * 0.1,
      h: box.h * 0.16,
      color: colors.accent,
      role: 'local',
      direction: 80,
      layerId,
      wet: 0.08,
    })
  }
  return paintMassOnLayer(doc, {
    x: box.x + box.w * 0.18,
    y: box.y + box.h * 0.22,
    w: box.w * 0.46,
    h: box.h * 0.28,
    color: towardWhite(colors.local, 0.04),
    role: 'local',
    direction: lightAngle + 8,
    layerId,
    wet: 0.62,
  })
}

export function autoFixSubject(doc: DrawDoc, session: SubjectSession): { doc: DrawDoc; metrics: SubjectMetrics; autoFixes: RefineAction[] } {
  setSubjectSession(session)
  const layer = doc.layers.find((l) => l.id === session.layerId)
  if (!layer) throw new Error('没有选中的图层')
  let next = doc
  const applied: RefineAction[] = []
  let metrics = measureLayer(next, session)
  for (const action of pickAutoFixes(metrics)) {
    next = refineSubjectOnDoc(next, action, session)
    applied.push(action)
    metrics = measureLayer(next, session)
    if (applied.length >= 2) break
  }
  return { doc: next, metrics, autoFixes: applied }
}

export function measureLayer(doc: DrawDoc, session: SubjectSession): SubjectMetrics {
  const layer = doc.layers.find((l) => l.id === session.layerId)
  if (!layer) throw new Error('没有选中的图层')
  return measureSubject(
    rasterizeLayer(doc, layer),
    doc.width,
    doc.height,
    session.measure,
    session.lightAngle,
    session.box,
  )
}

function coverBrightPixels(doc: DrawDoc, session: SubjectSession, pull: number): DrawDoc {
  const flat = flattenLayerToRaster(doc, session.layerId)
  const layer = flat.layers.find((l) => l.id === session.layerId)
  if (!layer) throw new Error('没有选中的图层')
  const rgba = rasterizeLayer(flat, layer)
  const metrics = measureSubject(rgba, flat.width, flat.height, session.measure, session.lightAngle, session.box)
  const cut = Math.max(metrics.lightMean * 1.08, metrics.darkMean + 6)
  const [lr, lg, lb] = parseColor(session.colors.local)
  for (let y = 0; y < flat.height; y += 1) {
    for (let x = 0; x < flat.width; x += 1) {
      if (!pointInAnyMass(x, y, session.silhouette)) continue
      const i = (y * flat.width + x) * 4
      if (rgba[i + 3]! <= 20) continue
      if (lumaAt(rgba, flat.width, x, y) < cut) continue
      rgba[i] = Math.round(rgba[i]! + (lr - rgba[i]!) * pull)
      rgba[i + 1] = Math.round(rgba[i + 1]! + (lg - rgba[i + 1]!) * pull)
      rgba[i + 2] = Math.round(rgba[i + 2]! + (lb - rgba[i + 2]!) * pull)
    }
  }
  return writeLayerRgba(flat, rgba, layer.id)
}

function ellipseArc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  nx: number,
  ny: number,
  spread: number,
  count: number,
) {
  const mid = Math.atan2(ny, nx)
  const half = spread / 2
  const points = []
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0 : i / (count - 1)
    const a = mid - half + t * spread
    points.push({
      x: cx + Math.cos(a) * rx,
      y: cy + Math.sin(a) * ry,
      pressure: 0.58 + (1 - Math.abs(t * 2 - 1)) * 0.28,
    })
  }
  return points
}
