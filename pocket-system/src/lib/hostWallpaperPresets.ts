import { allowOfficialHostUrl } from './cloud/officialNetwork.ts'
import { WALLPAPER_HOST_BASE } from './cloud/pocketPackHost.ts'
import {
  HOST_WALLPAPER_NIGHT_SLATE_FALLBACK,
  HOST_WALLPAPER_SOFT_BLOOM_FALLBACK,
  HOST_WALLPAPER_SOFT_PRISM_FALLBACK,
} from './hostWallpaperPaint.ts'
import type { HostWallpaperTone } from './hostWallpaperTone.ts'

export const HOST_WALLPAPER_PRESET_KEY = 'sepzok.hostWallpaperPreset.v1'
export const HOST_WALLPAPER_DEFAULT_PRESET_ID = 'soft-prism' as const
/** Default soft-prism ships in the install package (public/), not only on hosting. */
export const HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH =
  '/host-wallpapers/soft-prism.png' as const

export type HostWallpaperPresetId =
  | 'soft-prism'
  | 'rainbow-mist'
  | 'apricot'
  | 'mint'
  | 'lavender'
  | 'warm-crane'
  | 'clean-fronds'
  | 'soft-bloom'
  | 'night-slate'
  | 'daylight'
  | 'landscape'

export type HostWallpaperPreset = {
  id: HostWallpaperPresetId
  src: string
  /** Native CSS image for offline presets. No download or object URL. */
  gradient?: `linear-gradient(${string})`
  tone: HostWallpaperTone
  /** Solid fill while the hosted image URL is refused / not yet a blob. */
  fallback: string
  labelKey:
    | 'settings.wallpaper.preset.softPrism'
    | 'settings.wallpaper.preset.rainbowMist'
    | 'settings.wallpaper.preset.apricot'
    | 'settings.wallpaper.preset.mint'
    | 'settings.wallpaper.preset.lavender'
    | 'settings.wallpaper.preset.warmCrane'
    | 'settings.wallpaper.preset.cleanFronds'
    | 'settings.wallpaper.preset.softBloom'
    | 'settings.wallpaper.preset.nightSlate'
    | 'settings.wallpaper.preset.daylight'
    | 'settings.wallpaper.preset.landscape'
}

export function hostedWallpaperUrl(file: string): string {
  const root = WALLPAPER_HOST_BASE.trim().replace(/\/$/, '')
  const name = file.trim()
  if (!root || !name) return ''
  return allowOfficialHostUrl(`${root}/${name}`)
}

export const HOST_WALLPAPER_PRESETS: readonly HostWallpaperPreset[] = [
  {
    id: 'soft-prism',
    src: HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH,
    tone: 'light',
    fallback: HOST_WALLPAPER_SOFT_PRISM_FALLBACK,
    labelKey: 'settings.wallpaper.preset.softPrism',
  },
  {
    id: 'rainbow-mist',
    src: '',
    gradient: 'linear-gradient(135deg,#bce5df,#bcd7f2 41%,#e4d2ec 70%,#fae4ba)',
    tone: 'light',
    fallback: '#bce5df',
    labelKey: 'settings.wallpaper.preset.rainbowMist',
  },
  {
    id: 'apricot',
    src: '',
    gradient: 'linear-gradient(140deg,#ffedce,#edc7bc)',
    tone: 'light',
    fallback: '#ffedce',
    labelKey: 'settings.wallpaper.preset.apricot',
  },
  {
    id: 'mint',
    src: '',
    gradient: 'linear-gradient(125deg,#e3edd3,#a5d6cb)',
    tone: 'light',
    fallback: '#e3edd3',
    labelKey: 'settings.wallpaper.preset.mint',
  },
  {
    id: 'lavender',
    src: '',
    gradient: 'linear-gradient(130deg,#eae9fb,#bebcde)',
    tone: 'light',
    fallback: '#eae9fb',
    labelKey: 'settings.wallpaper.preset.lavender',
  },
  {
    id: 'warm-crane',
    src: hostedWallpaperUrl('warm-crane.jpg'),
    tone: 'light',
    fallback: '#f3ebe3',
    labelKey: 'settings.wallpaper.preset.warmCrane',
  },
  {
    id: 'clean-fronds',
    src: hostedWallpaperUrl('clean-fronds.jpg'),
    tone: 'light',
    fallback: '#e8f0ea',
    labelKey: 'settings.wallpaper.preset.cleanFronds',
  },
  {
    id: 'soft-bloom',
    src: hostedWallpaperUrl('soft-bloom.png'),
    tone: 'light',
    fallback: HOST_WALLPAPER_SOFT_BLOOM_FALLBACK,
    labelKey: 'settings.wallpaper.preset.softBloom',
  },
  {
    id: 'night-slate',
    src: hostedWallpaperUrl('night-slate.png'),
    tone: 'dark',
    fallback: HOST_WALLPAPER_NIGHT_SLATE_FALLBACK,
    labelKey: 'settings.wallpaper.preset.nightSlate',
  },
  {
    id: 'daylight',
    src: hostedWallpaperUrl('daylight.jpg'),
    tone: 'light',
    fallback: '#eef2f6',
    labelKey: 'settings.wallpaper.preset.daylight',
  },
  {
    id: 'landscape',
    src: hostedWallpaperUrl('landscape.jpg'),
    tone: 'dark',
    fallback: '#1a2332',
    labelKey: 'settings.wallpaper.preset.landscape',
  },
]

export const HOST_WALLPAPER_DEFAULT_SRC = HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH

/** High-res landscape soft wash for desktop canvas (not the phone default PNG). */
export const HOST_WALLPAPER_DESKTOP_SOFT_PRISM_SRC = hostedWallpaperUrl(
  'soft-prism-desktop.png',
)

/** Retired preset ids still stored on devices → night-slate, not the new default. */
const RETIRED_PRESET_TO_NIGHT_SLATE = new Set(['ink', 'graphite'])

export function isHostWallpaperPresetId(
  value: unknown,
): value is HostWallpaperPresetId {
  return HOST_WALLPAPER_PRESETS.some((row) => row.id === value)
}

export function resolveHostWallpaperPresetId(
  raw: unknown,
): HostWallpaperPresetId {
  if (typeof raw === 'string' && RETIRED_PRESET_TO_NIGHT_SLATE.has(raw)) {
    return 'night-slate'
  }
  return isHostWallpaperPresetId(raw) ? raw : HOST_WALLPAPER_DEFAULT_PRESET_ID
}

export function hostWallpaperPresetById(
  id: HostWallpaperPresetId,
): HostWallpaperPreset {
  const found = HOST_WALLPAPER_PRESETS.find((row) => row.id === id)
  if (found) return found
  const fallback = HOST_WALLPAPER_PRESETS[0]
  if (!fallback) throw new Error('壁纸无效')
  return fallback
}
