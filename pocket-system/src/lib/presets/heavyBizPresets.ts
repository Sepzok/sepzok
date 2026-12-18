/** Business presets gated by Studio allowHeavyProjects. */

export const HEAVY_BIZ_PRESET_IDS = [
  'webgl-scene-lite',
  'webgl-scene-full',
  'webgl-scene-character',
  'webgl-avatar-studio',
  'webgl-model-studio',
  'webgl-scene-game',
  'webgl-scene-royale',
  'webgl-scene-moba',
  'webgl-scene-wilds',
  'webgl-scene-runner',
  'webgl-scene-defense',
  'webgl-asset-showcase',
] as const

export type HeavyBizPresetId = (typeof HEAVY_BIZ_PRESET_IDS)[number]

export function isHeavyBizPreset(presetId: string): boolean {
  return (HEAVY_BIZ_PRESET_IDS as readonly string[]).includes(presetId)
}
