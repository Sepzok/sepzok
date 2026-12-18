export const DRAW_FORMAT = 'sepzok-draw' as const
/** Open-source purge: no leftover formats. */
export const DRAW_FORMAT_LEFTOVERS = [] as const

export const DRAW_VERSION = 1 as const
export const MAX_SIZE = 2048
export const MAX_LAYERS = 16
/** 人手新建画布 */
export const DEFAULT_DOC_SIZE = 1024
/** Studio / 游戏图标默认边长 */
export const DEFAULT_SPRITE_SIZE = 128
export const DEFAULT_SIZE = DEFAULT_SPRITE_SIZE

export type DrawLevel = 'shape' | 'paint'
export type DrawKind = 'icon' | 'tile' | 'sprite' | 'sheet' | 'actor-parts'
export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'path'
export type LayerKind = 'shape' | 'raster'

export type DrawShape = {
  id: string
  kind: ShapeKind
  x: number
  y: number
  w: number
  h: number
  fill: string
  stroke?: string
  strokeWidth?: number
  points?: Array<{ x: number; y: number }>
}

export type DrawLayer = {
  id: string
  name: string
  visible: boolean
  opacity: number
  kind: LayerKind
  shapes: DrawShape[]
  /** raw RGBA bytes as base64; only for raster layers */
  rgbaB64?: string
}

export type DrawSlice = {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
}

export type SubjectPartId = 'body' | 'dent' | 'stem' | 'leaf'

export type SubjectAdjust = {
  organic: number
  stemDx: number
  stemDy: number
  leafDx: number
  leafDy: number
}

export type SubjectPartRef = {
  id: SubjectPartId
  kind: SubjectPartId
  name: string
}

export type SubjectState = {
  form: 'apple' | 'pear' | 'bottle' | 'blob'
  material: 'fruit' | 'metal' | 'glass' | 'cloth' | 'skin' | 'paint'
  box: { x: number; y: number; w: number; h: number }
  lightAngle: number
  colors: {
    local: string
    shadow: string
    light: string
    bounce: string
    highlight: string
    spec: string
    accent: string
    ground?: string
  }
  adjust: SubjectAdjust
  parts: SubjectPartRef[]
  layerId: string
}

export type DrawDoc = {
  format: typeof DRAW_FORMAT
  version: typeof DRAW_VERSION
  name: string
  width: number
  height: number
  background: string
  palette: string[]
  layers: DrawLayer[]
  selectedLayerId: string | null
  selectedShapeIds: string[]
  slices: DrawSlice[]
  level: DrawLevel
  kind: DrawKind
  subject?: SubjectState
}

export type GeneratedImage = {
  width: number
  height: number
  pngBase64?: string
  rgba?: Uint8ClampedArray | number[]
}

export type SpriteResult = {
  doc: DrawDoc
  pngBase64: string
  kind: DrawKind
  level: DrawLevel
  logs: string[]
  parts?: Array<{ name: string; pngBase64: string }>
  sheet?: { pngBase64: string; frames: DrawSlice[] }
}
