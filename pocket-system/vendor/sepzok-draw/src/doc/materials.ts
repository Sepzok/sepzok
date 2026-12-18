import { parseColor } from './raster.ts'

export type SubjectForm = 'apple' | 'pear' | 'bottle' | 'blob'
export type SubjectMaterial = 'fruit' | 'metal' | 'glass' | 'cloth' | 'skin' | 'paint'

export const FORM_DEFAULT_MATERIAL: Record<SubjectForm, SubjectMaterial> = {
  apple: 'fruit',
  pear: 'fruit',
  bottle: 'glass',
  blob: 'paint',
}

export type MaterialColors = {
  local: string
  shadow: string
  light: string
  bounce: string
  highlight: string
  spec: string
  accent: string
  ground?: string
}

export function parseForm(raw: unknown): SubjectForm {
  if (raw === 'apple' || raw === 'pear' || raw === 'bottle' || raw === 'blob') return raw
  throw new Error('要写 form')
}

export function parseMaterial(raw: unknown): SubjectMaterial | undefined {
  if (raw == null || raw === '') return undefined
  if (
    raw === 'fruit' ||
    raw === 'metal' ||
    raw === 'glass' ||
    raw === 'cloth' ||
    raw === 'skin' ||
    raw === 'paint'
  ) {
    return raw
  }
  throw new Error('材质无效')
}

export function resolveMaterialColors(material: SubjectMaterial, local: string): MaterialColors {
  if (material === 'fruit') {
    const shadow = shiftHue(local, 26, -0.22, 0.08)
    return {
      local,
      shadow,
      light: shiftHue(local, -8, 0.2, -0.04),
      bounce: shiftHue(shadow, -22, 0.1, 0.1),
      highlight: towardWhite(shiftHue(local, -6, 0.24, -0.1), 0.28),
      spec: towardWhite(shiftHue(local, -4, 0.28, -0.14), 0.42),
      accent: '#4a7a2e',
    }
  }
  if (material === 'metal') {
    const shadow = shiftHue(local, 8, -0.28, -0.28)
    return {
      local: shiftHue(local, 0, 0, -0.18),
      shadow,
      light: towardWhite(local, 0.38),
      bounce: shiftHue(shadow, 16, 0.08, 0.04),
      highlight: towardWhite(local, 0.72),
      spec: '#f3f5f7',
      accent: shiftHue(local, 0, -0.12, -0.2),
    }
  }
  if (material === 'glass') {
    const shadow = shiftHue(local, 18, -0.18, 0.04)
    return {
      local: shiftHue(local, 0, 0.08, -0.06),
      shadow,
      light: towardWhite(local, 0.34),
      bounce: shiftHue(shadow, -8, 0.1, 0.02),
      highlight: towardWhite(local, 0.58),
      spec: '#f8fbff',
      accent: shiftHue(local, 12, -0.06, 0.04),
    }
  }
  if (material === 'cloth') {
    const shadow = shiftHue(local, 4, -0.2, 0.06)
    return {
      local,
      shadow,
      light: shiftHue(local, -4, 0.12, -0.02),
      bounce: shiftHue(shadow, -10, 0.06, 0.04),
      highlight: shiftHue(local, -4, 0.16, -0.04),
      spec: shiftHue(local, -4, 0.2, -0.06),
      accent: shiftHue(local, 8, -0.08, 0.04),
    }
  }
  if (material === 'skin') {
    const shadow = shiftHue(local, 18, -0.18, 0.02)
    return {
      local,
      shadow,
      light: shiftHue(local, -6, 0.16, -0.04),
      bounce: shiftHue(shadow, -20, 0.1, 0.08),
      highlight: towardWhite(shiftHue(local, -8, 0.18, -0.08), 0.22),
      spec: towardWhite(local, 0.36),
      accent: shiftHue(local, 12, -0.1, 0.04),
    }
  }
  const shadow = shiftHex(local, -0.32, 0.1)
  const light = shiftHex(local, 0.26, -0.08)
  return {
    local,
    shadow,
    light,
    bounce: shiftHex(shadow, 0.12, 0.08),
    highlight: towardWhite(shiftHex(light, 0.16, -0.12), 0.42),
    spec: towardWhite(light, 0.62),
    accent: shiftHex(local, -0.08, 0.04),
  }
}

export function applyColorOverrides(
  base: MaterialColors,
  overrides: { shadow?: string; light?: string; accent?: string; ground?: string },
): MaterialColors {
  return {
    ...base,
    shadow: overrides.shadow ?? base.shadow,
    light: overrides.light ?? base.light,
    accent: overrides.accent ?? base.accent,
    ground: overrides.ground ?? base.ground,
  }
}

export function towardWhite(input: string, t: number): string {
  const [r, g, b] = parseColor(input)
  const k = Math.max(0, Math.min(1, t))
  return `#${hex2(r + (255 - r) * k)}${hex2(g + (255 - g) * k)}${hex2(b + (255 - b) * k)}`
}

export function towardBlack(input: string, t: number): string {
  const [r, g, b] = parseColor(input)
  const k = 1 - Math.max(0, Math.min(1, t))
  return `#${hex2(r * k)}${hex2(g * k)}${hex2(b * k)}`
}

export function shiftHex(input: string, dL: number, dS: number): string {
  return shiftHue(input, 0, dL, dS)
}

export function shiftHue(input: string, dH: number, dL: number, dS: number): string {
  const [r, g, b] = parseColor(input)
  let [h, s, l] = rgbToHsl(r, g, b)
  h = (h + dH) % 360
  if (h < 0) h += 360
  l = Math.max(0, Math.min(1, l + dL))
  s = Math.max(0, Math.min(1, s + dS))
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
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
}
