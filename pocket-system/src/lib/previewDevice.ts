export const PREVIEW_PORTRAIT = { width: 390, height: 844 }
export const PREVIEW_LANDSCAPE = { width: 844, height: 390 }
export const PREVIEW_COMPACT = { width: 360, height: 780 }
export const PREVIEW_TABLET = { width: 768, height: 1024 }
/** Status-bar / home-indicator insets inside the preview glass (CSS px). */
export const PREVIEW_SAFE_TOP = 47
export const PREVIEW_SAFE_BOTTOM = 21
// Keep BEZEL_SAFE_* in StudioLivePreviewFrame.kt equal — previewWebNativeParity.test.ts.
export const PREVIEW_KEYBOARD = 280
/** Short side at or below this, plus coarse / no-hover or a phone UA, counts as a phone host. */
export const PREVIEW_PHONE_SHORT_SIDE = 520

export const PREVIEW_SCENE_IDS = [
  'phone-portrait',
  'phone-landscape',
  'compact-portrait',
  'tablet-portrait',
  'this-device',
] as const

export type PreviewSceneId = (typeof PREVIEW_SCENE_IDS)[number]

export type PreviewSceneDef = {
  id: PreviewSceneId
  /** CSS px the iframe sees. `host` follows the measured Studio canvas. */
  width: number | 'host'
  height: number | 'host'
  bezel: boolean
  i18nKey: string
}

export const PREVIEW_SCENES: Record<PreviewSceneId, PreviewSceneDef> = {
  'phone-portrait': {
    id: 'phone-portrait',
    width: PREVIEW_PORTRAIT.width,
    height: PREVIEW_PORTRAIT.height,
    bezel: true,
    i18nKey: 'studio.preview.scene.phonePortrait',
  },
  'phone-landscape': {
    id: 'phone-landscape',
    width: PREVIEW_LANDSCAPE.width,
    height: PREVIEW_LANDSCAPE.height,
    bezel: true,
    i18nKey: 'studio.preview.scene.phoneLandscape',
  },
  'compact-portrait': {
    id: 'compact-portrait',
    width: PREVIEW_COMPACT.width,
    height: PREVIEW_COMPACT.height,
    bezel: false,
    i18nKey: 'studio.preview.scene.compact',
  },
  'tablet-portrait': {
    id: 'tablet-portrait',
    width: PREVIEW_TABLET.width,
    height: PREVIEW_TABLET.height,
    bezel: false,
    i18nKey: 'studio.preview.scene.tablet',
  },
  'this-device': {
    id: 'this-device',
    width: 'host',
    height: 'host',
    bezel: false,
    i18nKey: 'studio.preview.scene.thisDevice',
  },
}

export type PreviewDeviceOrientation = 'portrait' | 'landscape'

export function isPreviewSceneId(value: unknown): value is PreviewSceneId {
  return (
    typeof value === 'string' &&
    (PREVIEW_SCENE_IDS as readonly string[]).includes(value)
  )
}

export function previewDeviceSize(orientation: PreviewDeviceOrientation): {
  width: number
  height: number
} {
  return orientation === 'landscape' ? PREVIEW_LANDSCAPE : PREVIEW_PORTRAIT
}

export type PreviewHostSize = { width: number; height: number }

/** CSS viewport the sandbox iframe must have. Scale must not call this. */
export function previewSceneCssSize(
  sceneId: PreviewSceneId,
  host: PreviewHostSize,
): { width: number; height: number } {
  const scene = PREVIEW_SCENES[sceneId]
  const width = scene.width === 'host' ? Math.max(1, Math.round(host.width)) : scene.width
  const height =
    scene.height === 'host' ? Math.max(1, Math.round(host.height)) : scene.height
  return { width, height }
}

/**
 * Visual size after zoom. Does not change CSS px the iframe should report.
 * Negative test: this must not be used as the iframe layout size.
 */
export function previewSceneVisualSize(
  css: { width: number; height: number },
  scale: number,
): { width: number; height: number } {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1
  return { width: css.width * s, height: css.height * s }
}

/**
 * Snap contain-fit zoom so the visual width is a whole CSS pixel.
 * Subpixel `transform: scale` / zoom is why 5173 preview text goes soft.
 * Does not change iframe CSS px — only the zoom factor applied around it.
 */
export function snapPreviewSceneScale(
  css: { width: number; height: number },
  scale: number,
): number {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1
  const cssW = Math.max(1, css.width)
  const visualW = Math.max(1, Math.round(cssW * s))
  return visualW / cssW
}

export function defaultPreviewSceneId(opts: {
  chromeHost: boolean
  landscape: boolean
}): PreviewSceneId {
  if (opts.landscape) return 'phone-landscape'
  return opts.chromeHost ? 'phone-portrait' : 'this-device'
}

/** Phone-frame bezel on Studio chrome hosts, including the create work stage. */
export function shouldShowPreviewBezel(opts: {
  chromeHost: boolean
}): boolean {
  return opts.chromeHost
}

/** Studio preview always draws float chrome. RunView stays unframed. */
export function shouldShowPreviewDeviceChrome(opts?: {
  surface?: 'studio-create' | 'run'
}): boolean {
  if (opts?.surface === 'run') return false
  return true
}
