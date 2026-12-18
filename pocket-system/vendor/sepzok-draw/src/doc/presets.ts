import type { BrushSettings } from './brush.ts'

export type BrushPresetId =
  | 'hard-round'
  | 'soft-round'
  | 'pencil'
  | 'ink'
  | 'marker'
  | 'airbrush'
  | 'charcoal'
  | 'pixel'
  | 'oil'

export type BrushPreset = {
  id: BrushPresetId
  label: string
  brush: Omit<BrushSettings, 'size' | 'color' | 'erase'>
}

export const BRUSH_PRESETS: BrushPreset[] = [
  {
    id: 'hard-round',
    label: '硬圆',
    brush: {
      hardness: 0.72,
      opacity: 1,
      flow: 1,
      spacing: 0.28,
      angle: 0,
      roundness: 1,
      followDirection: false,
      scatter: 0,
      texture: 0,
      wetEdges: 0,
      smoothing: 0,
      sizePressure: true,
      minSize: 0.08,
      pixelSnap: false,
    },
  },
  {
    id: 'soft-round',
    label: '软边',
    brush: {
      hardness: 0,
      opacity: 1,
      flow: 1,
      spacing: 0.36,
      angle: 0,
      roundness: 1,
      followDirection: false,
      scatter: 0,
      texture: 0,
      wetEdges: 0,
      smoothing: 0.08,
      sizePressure: true,
      minSize: 0.08,
      pixelSnap: false,
    },
  },
  {
    id: 'pencil',
    label: '铅笔',
    brush: {
      hardness: 0.35,
      opacity: 1,
      flow: 0.72,
      spacing: 0.18,
      angle: 0,
      roundness: 0.85,
      followDirection: false,
      scatter: 0.12,
      texture: 0.7,
      wetEdges: 0,
      smoothing: 0.12,
      sizePressure: true,
      minSize: 0.15,
      pixelSnap: false,
    },
  },
  {
    id: 'ink',
    label: '墨线',
    brush: {
      hardness: 0.92,
      opacity: 1,
      flow: 1,
      spacing: 0.16,
      angle: 0,
      roundness: 0.55,
      followDirection: true,
      scatter: 0,
      texture: 0,
      wetEdges: 0,
      smoothing: 0.42,
      sizePressure: true,
      minSize: 0.12,
      pixelSnap: false,
    },
  },
  {
    id: 'marker',
    label: '马克笔',
    brush: {
      hardness: 0.55,
      opacity: 1,
      flow: 0.88,
      spacing: 0.12,
      angle: 35,
      roundness: 0.45,
      followDirection: false,
      scatter: 0,
      texture: 0,
      wetEdges: 0.65,
      smoothing: 0.2,
      sizePressure: false,
      pixelSnap: false,
    },
  },
  {
    id: 'airbrush',
    label: '喷枪',
    brush: {
      hardness: 0,
      opacity: 1,
      flow: 0.18,
      spacing: 0.22,
      angle: 0,
      roundness: 1,
      followDirection: false,
      scatter: 0,
      texture: 0,
      wetEdges: 0,
      smoothing: 0.55,
      sizePressure: true,
      flowPressure: true,
      sizeVelocity: -0.25,
      minSize: 0.2,
      pixelSnap: false,
    },
  },
  {
    id: 'charcoal',
    label: '炭笔',
    brush: {
      hardness: 0.2,
      opacity: 1,
      flow: 0.55,
      spacing: 0.2,
      angle: 0,
      roundness: 0.75,
      followDirection: false,
      scatter: 0.55,
      texture: 0.85,
      wetEdges: 0,
      smoothing: 0.08,
      sizePressure: true,
      sizeVelocity: 0.35,
      minSize: 0.2,
      pixelSnap: false,
    },
  },
  {
    id: 'pixel',
    label: '像素',
    brush: {
      hardness: 1,
      opacity: 1,
      flow: 1,
      spacing: 1,
      angle: 0,
      roundness: 1,
      followDirection: false,
      scatter: 0,
      texture: 0,
      wetEdges: 0,
      smoothing: 0,
      sizePressure: false,
      pixelSnap: true,
    },
  },
  {
    id: 'oil',
    label: '油画',
    brush: {
      hardness: 0.25,
      opacity: 0.85,
      flow: 0.35,
      spacing: 0.22,
      angle: 25,
      roundness: 0.4,
      followDirection: true,
      scatter: 0.35,
      texture: 0.55,
      wetEdges: 0.35,
      wet: 0.48,
      pickup: 0.22,
      smoothing: 0.15,
      sizePressure: true,
      minSize: 0.2,
      pixelSnap: false,
    },
  },
]

export function resolveBrushPreset(name: string): BrushPreset | null {
  const key = name.trim()
  if (!key) return null
  return BRUSH_PRESETS.find((row) => row.id === key || row.label === key) ?? null
}

export function brushFromPreset(
  name: string,
  current?: Pick<BrushSettings, 'size' | 'color'>,
): BrushSettings {
  const preset = resolveBrushPreset(name)
  if (!preset) throw new Error(`未知笔刷：${name}`)
  return {
    ...preset.brush,
    size: current?.size ?? 28,
    color: current?.color,
  }
}
