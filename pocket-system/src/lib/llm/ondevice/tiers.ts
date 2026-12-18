/**
 * Built-in on-device short reply capability tiers.
 * Labels are Fast / Standard / High (not raw 0.8B / 2B).
 */
import type { AiModelRef, EffortModelTier } from '../../../types.ts'
import {
  getOnDeviceModel,
  ONDEVICE_MODELS,
  type OnDeviceCapabilityTier,
  type OnDeviceModelEntry,
} from './catalog.ts'
import { ONDEVICE_PROVIDER_ID } from './ids.ts'
import { firstRowWhenCatalogPresent } from '../../ondevice/catalogPresence.ts'

export type { OnDeviceCapabilityTier }

export const ONDEVICE_CAPABILITY_TIERS = ['fast', 'standard', 'high'] as const

export const ONDEVICE_TIER_SETTINGS_KEY: Record<OnDeviceCapabilityTier, string> = {
  fast: 'settings.ondevice.tier.fast',
  standard: 'settings.ondevice.tier.standard',
  high: 'settings.ondevice.tier.high',
}

const EFFORT_SLOTS_BY_TIER: Record<OnDeviceCapabilityTier, EffortModelTier[]> = {
  fast: ['turbo'],
  standard: ['standard'],
  high: ['siege', 'uncapped'],
}

export function isOnDeviceCapabilityTier(
  value: string,
): value is OnDeviceCapabilityTier {
  return (ONDEVICE_CAPABILITY_TIERS as readonly string[]).includes(value)
}

export function modelIdFromCatalog(
  models: readonly Pick<OnDeviceModelEntry, 'id' | 'capabilityTier'>[],
  tier: OnDeviceCapabilityTier,
): string {
  const matches = models.filter((model) => model.capabilityTier === tier)
  return (
    firstRowWhenCatalogPresent(models, matches, `on-device catalog has no ${tier} model`)?.id ?? ''
  )
}

export function defaultModelIdForCapabilityTier(
  tier: OnDeviceCapabilityTier,
): string {
  return modelIdFromCatalog(ONDEVICE_MODELS, tier)
}

export function capabilityTierForModelId(
  modelId: string,
): OnDeviceCapabilityTier | undefined {
  const id = modelId.trim()
  if (!id) return undefined
  const entry = getOnDeviceModel(id)
  if (entry) return entry.capabilityTier
  return undefined
}

export function effortTiersForCapabilityTier(
  tier: OnDeviceCapabilityTier,
): EffortModelTier[] {
  return [...EFFORT_SLOTS_BY_TIER[tier]]
}

export function capabilityTierForEffort(
  effort: EffortModelTier,
): OnDeviceCapabilityTier {
  if (effort === 'turbo') return 'fast'
  if (effort === 'siege' || effort === 'uncapped') return 'high'
  return 'standard'
}

export function slmRefForCapabilityTier(
  tier: OnDeviceCapabilityTier,
): AiModelRef | null {
  const modelId = defaultModelIdForCapabilityTier(tier)
  if (!modelId) return null
  return {
    providerId: ONDEVICE_PROVIDER_ID,
    modelId,
  }
}

/** Default config-set SLM map: turbo=Fast, standard=Standard, siege/uncapped=High. */
export function defaultSlmBindings(): Partial<
  Record<EffortModelTier, AiModelRef | null>
> {
  return {
    turbo: slmRefForCapabilityTier('fast'),
    standard: slmRefForCapabilityTier('standard'),
    siege: slmRefForCapabilityTier('high'),
    uncapped: slmRefForCapabilityTier('high'),
  }
}

export function seedEmptySlmBindings(
  slm: Partial<Record<EffortModelTier, AiModelRef | null>> = {},
): Partial<Record<EffortModelTier, AiModelRef | null>> {
  const defaults = defaultSlmBindings()
  const next = { ...slm }
  for (const [tier, ref] of Object.entries(defaults) as Array<
    [EffortModelTier, AiModelRef | null]
  >) {
    if (!ref) continue
    if (next[tier]?.providerId && next[tier]?.modelId) continue
    next[tier] = ref
  }
  return next
}

export function installedModelIdForCapabilityTier(
  tier: OnDeviceCapabilityTier,
  installedModelIds: readonly string[],
): string {
  const wanted = defaultModelIdForCapabilityTier(tier)
  if (installedModelIds.includes(wanted)) return wanted
  for (const id of installedModelIds) {
    if (capabilityTierForModelId(id) === tier) return id
  }
  return ''
}

export function catalogModelsHaveDistinctTiers(
  models = ONDEVICE_MODELS,
): boolean {
  return ONDEVICE_CAPABILITY_TIERS.every((tier) =>
    models.some((model) => model.capabilityTier === tier),
  )
}
