/** Procedural host wallpapers: night-slate (navy) + soft-bloom (logo wash). */

export const HOST_WALLPAPER_NIGHT_SLATE_WIDTH = 1080
export const HOST_WALLPAPER_NIGHT_SLATE_HEIGHT = 1920
/** Prefetch solid for the night-slate preset (mid-field navy). */
export const HOST_WALLPAPER_NIGHT_SLATE_FALLBACK = '#0a1d3a'

export const HOST_WALLPAPER_SOFT_BLOOM_WIDTH = HOST_WALLPAPER_NIGHT_SLATE_WIDTH
export const HOST_WALLPAPER_SOFT_BLOOM_HEIGHT = HOST_WALLPAPER_NIGHT_SLATE_HEIGHT
/** Prefetch solid for the soft-bloom preset only (not a global chrome wash). */
export const HOST_WALLPAPER_SOFT_BLOOM_FALLBACK = '#e8eef5'

/** Prefetch solid for soft-prism — matches JPG top sky (sampled ~#dfe9f7). */
export const HOST_WALLPAPER_SOFT_PRISM_FALLBACK = '#dfe9f7'

/**
 * Landscape desktop canvas wallpaper (DSH / Mac grid). Phone default soft-prism
 * ships at soft-bloom size in the install package; cover on a wide stage still
 * upscales — bake this 2560×1440 wash for desktop instead.
 */
export const HOST_WALLPAPER_DESKTOP_WIDTH = 2560
export const HOST_WALLPAPER_DESKTOP_HEIGHT = 1440

const TOP = [10, 38, 78] as const
const BOTTOM = [8, 16, 34] as const
const BLOOM = [70, 180, 255] as const
const BLOOM_X = 0.76
const BLOOM_Y = 0.17
const BLOOM_RADIUS = 0.58
const BLOOM_FALLOFF = 2.4
const BLOOM_CORE = 6
const BLOOM_MIX = 0.5
const CORE_MIX = 0.08

/** Clear pastel masses from logo hues — vivid enough to read, not muddy. */
const SOFT_BASE_TOP = [236, 242, 248] as const
const SOFT_BASE_BOTTOM = [248, 244, 236] as const
const SOFT_PALETTE = [
  [110, 188, 228], // sky
  [120, 196, 178], // mint
  [242, 176, 140], // peach
  [186, 158, 228], // lilac
  [255, 198, 136], // warm gold
  [148, 186, 220], // air blue
] as const

const SOFT_BLOOM_SEED = 0x53424c4d // 'SBLM'
const SOFT_BLOOM_COUNT = 7

type SoftBlob = {
  cx: number
  cy: number
  rx: number
  ry: number
  color: readonly [number, number, number]
  peak: number
  falloff: number
  warpAmp: number
  warpFreq: number
  warpPhase: number
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

/** Mulberry32 — same contract as scripts/lib/seeded-random.mjs */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildSoftBlobs(width: number, height: number): SoftBlob[] {
  const rand = mulberry32(SOFT_BLOOM_SEED)
  const blobs: SoftBlob[] = []
  for (let i = 0; i < SOFT_BLOOM_COUNT; i++) {
    const color = SOFT_PALETTE[i % SOFT_PALETTE.length]!
    const rx = (0.2 + rand() * 0.3) * width
    const ry = rx * (0.78 + rand() * 0.48)
    blobs.push({
      cx: (0.1 + rand() * 0.8) * width,
      cy: (0.08 + rand() * 0.84) * height,
      rx,
      ry,
      color,
      peak: 0.48 + rand() * 0.28,
      falloff: 1.05 + rand() * 0.65,
      warpAmp: 0.08 + rand() * 0.12,
      warpFreq: 1.4 + rand() * 2.0,
      warpPhase: rand() * Math.PI * 2,
    })
  }
  return blobs
}

export function rgbaPixel(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  xn: number,
  yn: number,
): [number, number, number] {
  const x = Math.round(xn * (width - 1))
  const y = Math.round(yn * (height - 1))
  const i = (y * width + x) * 4
  return [rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0]
}

export function paintNightSlateRgba(
  width = HOST_WALLPAPER_NIGHT_SLATE_WIDTH,
  height = HOST_WALLPAPER_NIGHT_SLATE_HEIGHT,
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4)
  const cx = BLOOM_X * width
  const cy = BLOOM_Y * height
  const rad = BLOOM_RADIUS * width
  const radY = rad * 1.18
  for (let y = 0; y < height; y++) {
    const ty = height === 1 ? 0 : y / (height - 1)
    const gt = ty ** 0.88
    const br = lerp(TOP[0], BOTTOM[0], gt)
    const bg = lerp(TOP[1], BOTTOM[1], gt)
    const bb = lerp(TOP[2], BOTTOM[2], gt)
    for (let x = 0; x < width; x++) {
      const dx = (x - cx) / rad
      const dy = (y - cy) / radY
      const d2 = dx * dx + dy * dy
      const glow = Math.exp(-d2 * BLOOM_FALLOFF)
      const core = Math.exp(-d2 * BLOOM_CORE)
      const i = (y * width + x) * 4
      rgba[i] = clampByte(
        br + (BLOOM[0] - br) * glow * BLOOM_MIX + (230 - br) * core * CORE_MIX,
      )
      rgba[i + 1] = clampByte(
        bg +
          (BLOOM[1] - bg) * glow * (BLOOM_MIX + 0.06) +
          (240 - bg) * core * CORE_MIX,
      )
      rgba[i + 2] = clampByte(
        bb +
          (BLOOM[2] - bb) * glow * (BLOOM_MIX + 0.12) +
          (255 - bb) * core * CORE_MIX * 0.7,
      )
      rgba[i + 3] = 255
    }
  }
  return rgba
}

/**
 * Clear logo-tint soft blooms: light wash + few translucent warped ellipses.
 * Fixed seed — bake must match unit tests.
 */
export function paintSoftBloomRgba(
  width = HOST_WALLPAPER_SOFT_BLOOM_WIDTH,
  height = HOST_WALLPAPER_SOFT_BLOOM_HEIGHT,
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4)
  const blobs = buildSoftBlobs(width, height)
  for (let y = 0; y < height; y++) {
    const ty = height === 1 ? 0 : y / (height - 1)
    const gt = ty ** 1.05
    let r = lerp(SOFT_BASE_TOP[0], SOFT_BASE_BOTTOM[0], gt)
    let g = lerp(SOFT_BASE_TOP[1], SOFT_BASE_BOTTOM[1], gt)
    let b = lerp(SOFT_BASE_TOP[2], SOFT_BASE_BOTTOM[2], gt)
    for (let x = 0; x < width; x++) {
      let pr = r
      let pg = g
      let pb = b
      for (const blob of blobs) {
        const nx = (x - blob.cx) / blob.rx
        const ny = (y - blob.cy) / blob.ry
        const ang = Math.atan2(ny, nx)
        const warp =
          1 +
          blob.warpAmp *
            Math.sin(ang * blob.warpFreq + blob.warpPhase + ny * 1.1)
        const d2 = (nx * nx + ny * ny) / (warp * warp)
        const glow = Math.exp(-d2 * blob.falloff) * blob.peak
        if (glow < 0.002) continue
        pr = pr + (blob.color[0] - pr) * glow
        pg = pg + (blob.color[1] - pg) * glow
        pb = pb + (blob.color[2] - pb) * glow
      }
      const i = (y * width + x) * 4
      rgba[i] = clampByte(pr)
      rgba[i + 1] = clampByte(pg)
      rgba[i + 2] = clampByte(pb)
      rgba[i + 3] = 255
    }
  }
  return rgba
}
