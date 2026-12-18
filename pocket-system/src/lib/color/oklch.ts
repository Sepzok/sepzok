/** OKLCH → sRGB hex. CSS `oklch()` is newer than the Chromium 97 baseline, so callers emit #rrggbb. */

export type Oklch = { l: number; c: number; h: number }

function linearToSrgb(channel: number): number {
  const c = Math.min(1, Math.max(0, channel))
  const encoded = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, encoded)) * 255)
}

/** Linear sRGB 0–1. Values outside 0–1 are out of gamut. */
export function oklchToLinearSrgb({ l, c, h }: Oklch): [number, number, number] {
  const rad = (h * Math.PI) / 180
  const a = c * Math.cos(rad)
  const b = c * Math.sin(rad)
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b
  const s_ = l - 0.0894841775 * a - 1.291485548 * b
  const L = l_ ** 3
  const M = m_ ** 3
  const S = s_ ** 3
  return [
    +4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ]
}

export function isLinearSrgbInGamut(rgb: readonly number[]): boolean {
  return rgb.every((channel) => channel >= -1e-4 && channel <= 1 + 1e-4)
}

export function oklchToHex(color: Oklch): string {
  const [r, g, b] = oklchToLinearSrgb(color)
  const hex = [r, g, b]
    .map((channel) => linearToSrgb(channel).toString(16).padStart(2, '0'))
    .join('')
  return `#${hex}`
}

/** Highest chroma at this lightness that stays inside sRGB. */
export function maxInGamutChroma(l: number, h: number, cap = 0.37): number {
  let lo = 0
  let hi = cap
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2
    if (isLinearSrgbInGamut(oklchToLinearSrgb({ l, c: mid, h }))) lo = mid
    else hi = mid
  }
  return lo
}
