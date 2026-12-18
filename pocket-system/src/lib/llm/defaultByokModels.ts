import type { AiModelConfig, ModelRateCny } from '../../types.ts'
import { DEFAULT_MODEL_RATES_CNY } from './cost.ts'
import { DEFAULT_MODELS } from './presets.generated.ts'
import { byokCategoriesForModel } from './modelCategories.ts'

export function defaultByokModels(
  modelIds: string[] = [...DEFAULT_MODELS],
  rates?: Record<string, ModelRateCny>,
  billingEnabled = true,
): AiModelConfig[] {
  return modelIds.map((id) => {
    const rate = rates?.[id] ?? DEFAULT_MODEL_RATES_CNY[id]
    return {
      id,
      billingEnabled,
      billingMethod: 'cny_token' as const,
      ratesCny: rate,
      categories: [...byokCategoriesForModel(id)],
    }
  })
}
