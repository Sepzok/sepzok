/**
 * Local quota units for model calls.
 * Official hops deduct on the server; BYOK only uses this locally.
 */

import {
  DEEPSEEK_FLASH_MODEL,
  DEEPSEEK_PRO_MODEL,
  remapRetiredDeepSeekModelId,
} from './presets.generated.ts'

export const DEFAULT_POINTS_PER_DEEPSEEK_FLASH = 1
export const DEFAULT_POINTS_PER_DEEPSEEK_PRO = 4
export const DEFAULT_POINTS_PER_LLM_TOKEN = 1

export type PointsLane = 'official' | 'byok'

export function pointsLaneFromTransport(
  transport: string | undefined,
): PointsLane | null {
  if (transport === 'pocket_proxy') return 'official'
  if (transport === 'byok') return 'byok'
  return null
}

export function pointsPerLlmTokenForModel(modelId: string): number {
  const remapped = remapRetiredDeepSeekModelId(modelId)
  if (remapped === DEEPSEEK_PRO_MODEL) return DEFAULT_POINTS_PER_DEEPSEEK_PRO
  if (remapped === DEEPSEEK_FLASH_MODEL) {
    return DEFAULT_POINTS_PER_DEEPSEEK_FLASH
  }
  return DEFAULT_POINTS_PER_LLM_TOKEN
}

export function pointsForLlmTokens(tokens: number, perToken = 1): number {
  const n = Number(tokens)
  const rate = Number(perToken)
  if (!Number.isFinite(n) || n <= 0) return 0
  if (!Number.isFinite(rate) || rate <= 0) return 0
  return Math.max(0, Math.floor(n * rate))
}

export function pointsForModelUsage(tokens: number, modelId: string): number {
  return pointsForLlmTokens(tokens, pointsPerLlmTokenForModel(modelId))
}
