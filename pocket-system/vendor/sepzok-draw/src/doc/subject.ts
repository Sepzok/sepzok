import { autoFixSubject, sessionFromState, setSubjectSession } from './critique.ts'
import { CALM_ORGANIC, formRecipe, namedSubjectParts, normalizeAdjust } from './forms.ts'
import { paintMassOnLayer } from './mass.ts'
import {
  applyColorOverrides,
  FORM_DEFAULT_MATERIAL,
  parseForm,
  resolveMaterialColors,
  type SubjectForm,
  type SubjectMaterial,
} from './materials.ts'
import { addLayer, writeLayerRgba } from './ops.ts'
import { rasterizePartMap } from './partMap.ts'
import { shadePartMapOnLayer } from './shade.ts'
import type { DrawDoc, SubjectAdjust, SubjectPartId, SubjectState } from './types.ts'

export type SubjectPaint = {
  x: number
  y: number
  w: number
  h: number
  local: string
  form: SubjectForm
  material?: SubjectMaterial
  shadow?: string
  light?: string
  accent?: string
  ground?: string
  lightAngle?: number
}

export function paintSubjectOnDoc(doc: DrawDoc, input: SubjectPaint) {
  if (input.w < 8 || input.h < 8) throw new Error('铺色范围太小')
  const form = parseForm(input.form)
  const material = input.material ?? FORM_DEFAULT_MATERIAL[form]
  const colors = applyColorOverrides(resolveMaterialColors(material, input.local), {
    shadow: input.shadow,
    light: input.light,
    accent: input.accent,
    ground: input.ground,
  })
  const lightAngle = input.lightAngle ?? 225
  const rad = (lightAngle * Math.PI) / 180
  const lx = Math.cos(rad)
  const ly = Math.sin(rad)
  const recipe = formRecipe(form, input, lightAngle)

  let next = doc
  if (colors.ground) {
    next = takeEmptyLayer(next, '底色')
    next = paintMassOnLayer(next, {
      x: Math.max(0, input.x - input.w * 0.18),
      y: Math.max(0, input.y + input.h * 0.42),
      w: Math.min(next.width, input.w * 1.42),
      h: Math.min(next.height, input.h * 0.72),
      color: colors.ground,
      role: 'ground',
      direction: lightAngle + 90,
      wet: 0.58,
    })
  }

  next = colors.ground ? addLayer(next, '投影') : takeEmptyLayer(next, '投影')
  const shadowBase = colors.ground ? mixHex(colors.ground, '#1a1410', 0.58) : mixHex(colors.shadow, '#1a1410', 0.55)
  next = paintMassOnLayer(next, {
    x: input.x + input.w * (0.06 - lx * 0.18),
    y: input.y + input.h * (0.7 - ly * 0.08),
    w: input.w * 0.9,
    h: input.h * 0.26,
    color: mixHex(shadowBase, colors.ground || colors.shadow, 0.28),
    role: 'ground',
    direction: lightAngle + 6,
    wet: 0.52,
  })
  next = paintMassOnLayer(next, {
    x: input.x + input.w * (0.2 - lx * 0.1),
    y: input.y + input.h * (0.78 - ly * 0.04),
    w: input.w * 0.52,
    h: input.h * 0.12,
    color: mixHex(shadowBase, '#14110e', 0.35),
    role: 'ground',
    direction: lightAngle + 4,
    wet: 0.28,
  })

  next = addLayer(next, '形体')
  const formId = next.selectedLayerId || next.layers[next.layers.length - 1]!.id
  const state: SubjectState = {
    form,
    material,
    box: { x: input.x, y: input.y, w: input.w, h: input.h },
    lightAngle,
    colors,
    adjust: normalizeAdjust(),
    parts: namedSubjectParts(recipe),
    layerId: formId,
  }
  next = paintFormOnLayer(next, formId, recipe, colors, material, lightAngle)
  next = { ...next, subject: state }
  const session = sessionFromState(state, recipe)
  return autoFixSubject(next, session)
}

export type SubjectAdjustInput = {
  part: SubjectPartId
  op: 'attach' | 'nudge' | 'calm'
  dx?: number
  dy?: number
}

export function adjustSubjectOnDoc(doc: DrawDoc, input: SubjectAdjustInput) {
  const state = doc.subject
  if (!state) throw new Error('还没有铺过物体')
  if (!doc.layers.some((l) => l.id === state.layerId)) throw new Error('还没有铺过物体')
  const adjust = applyPartOp(state.adjust, input)
  const recipe = formRecipe(state.form, state.box, state.lightAngle, adjust)
  const nextState: SubjectState = { ...state, adjust, parts: namedSubjectParts(recipe) }
  let next = clearRasterLayer(doc, state.layerId)
  next = paintFormOnLayer(next, state.layerId, recipe, state.colors, state.material, state.lightAngle)
  next = { ...next, subject: nextState }
  const session = sessionFromState(nextState, recipe)
  setSubjectSession(session)
  return { doc: next, session, adjust }
}

function applyPartOp(prev: SubjectAdjust, input: SubjectAdjustInput): SubjectAdjust {
  const next = { ...normalizeAdjust(prev) }
  if (input.op === 'calm') {
    if (input.part !== 'body') throw new Error('只有果身能收圆')
    next.organic = CALM_ORGANIC
    return next
  }
  if (input.op === 'attach') {
    if (input.part === 'stem') {
      next.stemDx = 0
      next.stemDy = 0
    } else if (input.part === 'leaf') {
      next.leafDx = 0
      next.leafDy = 0
    } else if (input.part === 'body') {
      next.organic = normalizeAdjust().organic
    }
    return next
  }
  if (input.part === 'stem') {
    next.stemDx += input.dx ?? 0
    next.stemDy += input.dy ?? 0
  } else if (input.part === 'leaf') {
    next.leafDx += input.dx ?? 0
    next.leafDy += input.dy ?? 0
  } else {
    throw new Error('果身不能 nudge，用 calm')
  }
  return next
}

function paintFormOnLayer(
  doc: DrawDoc,
  formId: string,
  recipe: ReturnType<typeof formRecipe>,
  colors: SubjectState['colors'],
  material: SubjectState['material'],
  lightAngle: number,
): DrawDoc {
  const map = rasterizePartMap(doc.width, doc.height, recipe, lightAngle)
  const stemLocal = '#6a4630'
  const leafLocal = colors.accent
  return shadePartMapOnLayer(
    doc,
    formId,
    map,
    recipe.parts,
    {
      body: colors,
      stem: {
        ...colors,
        local: stemLocal,
        shadow: mixHex(stemLocal, '#120c08', 0.4),
        light: mixHex(stemLocal, '#6a4a2a', 0.35),
        spec: mixHex(stemLocal, '#c8b48a', 0.2),
      },
      leaf: {
        ...colors,
        local: leafLocal,
        shadow: mixHex(leafLocal, '#1a1a1a', 0.35),
        light: leafLocal,
        spec: mixHex(leafLocal, '#f4f7ee', 0.25),
      },
    },
    {
      lightAngle,
      wrap: material === 'metal' ? 0.16 : 0.35,
      specPower: material === 'metal' ? 96 : material === 'cloth' ? 22 : 92,
      specStrength: material === 'cloth' || material === 'paint' ? 0.22 : 0.74,
      bounceAmt: 0.24,
    },
  )
}

function clearRasterLayer(doc: DrawDoc, layerId: string): DrawDoc {
  return writeLayerRgba(doc, new Uint8ClampedArray(doc.width * doc.height * 4), layerId)
}

function mixHex(a: string, b: string, t: number): string {
  const pa = parseRgb(a)
  const pb = parseRgb(b)
  return `#${hex2(pa[0] + (pb[0] - pa[0]) * t)}${hex2(pa[1] + (pb[1] - pa[1]) * t)}${hex2(pa[2] + (pb[2] - pa[2]) * t)}`
}

function parseRgb(input: string): [number, number, number] {
  const h = input.startsWith('#') ? input.slice(1) : input
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

function hex2(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
}

function takeEmptyLayer(doc: DrawDoc, name: string): DrawDoc {
  const cur = doc.layers.find((l) => l.id === doc.selectedLayerId)
  if (cur && cur.kind !== 'raster' && cur.shapes.length === 0) {
    return {
      ...doc,
      layers: doc.layers.map((l) => (l.id === cur.id ? { ...l, name } : l)),
    }
  }
  return addLayer(doc, name)
}
