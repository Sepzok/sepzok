import type { AiProviderConfig, ApiSettings, LlmCapabilityId } from '../../types'
import {
  listVisibleAiGenerations,
  type ListedAiSource,
} from '../capability/contributions.ts'
import { ownChatConnection } from './chatConnection.ts'
import { CATALOGS } from '../i18n/catalog.ts'
import { officialNetworkAllowed } from '../cloud/officialNetwork.ts'
import {
  findProvider,
  isByokHttpProvider,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import { ONDEVICE_PROVIDER_ID } from './ondevice/ids.ts'
import {
  ensureConfigSets,
  findDefaultConfigSetId,
  LOCAL_CAPABILITIES,
  tiersForCapability,
} from './configSets.ts'
import {
  applyLocalDialogueBinding,
  applyLocalSlotBinding,
} from './slotPrefs.ts'

export type AiHubPurposeRow = {
  capability: LlmCapabilityId
  providerId: string | null
  providerName: string | null
  modelId: string | null
  unavailable: boolean
}

/** Hub sections: everyday chat, then speech, then the rest. Each capability once. */
export const AI_HUB_GROUPS: readonly {
  id: 'dialogue' | 'voice' | 'ability'
  titleKey: string
  capabilities: readonly LlmCapabilityId[]
}[] = [
  {
    id: 'dialogue',
    titleKey: 'settings.ai.hub.group.dialogue',
    capabilities: ['text'],
  },
  {
    id: 'voice',
    titleKey: 'settings.ai.hub.group.voice',
    capabilities: [],
  },
  {
    id: 'ability',
    titleKey: 'settings.ai.hub.group.ability',
    capabilities: [],
  },
]

export function aiHubGroupedPurposeRows(
  rows: readonly AiHubPurposeRow[],
): Array<(typeof AI_HUB_GROUPS)[number] & { rows: AiHubPurposeRow[] }> {
  const byCapability = new Map(rows.map((row) => [row.capability, row]))
  const claimed = new Set<LlmCapabilityId>()
  const groups = AI_HUB_GROUPS.map((group) => {
    const groupRows = group.capabilities.flatMap((capability) => {
      const row = byCapability.get(capability)
      if (!row) return []
      claimed.add(capability)
      return [row]
    })
    return { ...group, rows: groupRows }
  })
  const extra = rows.filter((row) => !claimed.has(row.capability))
  for (const row of extra) {
    const groupId = hubGroupForPurpose(row.capability)
    const group =
      groups.find((item) => item.id === groupId) ??
      groups.find((item) => item.id === 'ability')
    if (group) group.rows = [...group.rows, row]
  }
  return groups.filter((group) => group.rows.length > 0)
}

function hubGroupForPurpose(
  capability: LlmCapabilityId,
): 'dialogue' | 'voice' | 'ability' {
  for (const row of listVisibleAiGenerations()) {
    if (row.purposeId !== capability) continue
    if (
      row.hubGroup === 'dialogue' ||
      row.hubGroup === 'voice' ||
      row.hubGroup === 'ability'
    ) {
      return row.hubGroup
    }
  }
  return 'ability'
}

function capabilityHasHubTitle(capability: LlmCapabilityId): boolean {
  const key = `settings.ai.capability.${capability}`
  const zh = CATALOGS['zh-CN'][key]
  return Boolean(zh?.trim())
}

// Image understanding is not a separate hub purpose: most chat models take
// images now, so a dedicated "图片理解" row only adds a second model to
// configure. The visual slot still exists internally (configSets seeding
// from vision-capable models) — it just is not a user-facing purpose row.
const HUB_BASE: readonly LlmCapabilityId[] = ['text']

function isLocalCapability(value: string): value is LlmCapabilityId {
  return (LOCAL_CAPABILITIES as readonly string[]).includes(value)
}

/** Everyday purposes, plus generation purposes whose plugin is on. */
export function hubListedCapabilityIds(): LlmCapabilityId[] {
  const ids: LlmCapabilityId[] = []
  const seen = new Set<string>()
  for (const capability of HUB_BASE) {
    if (!capabilityHasHubTitle(capability) || seen.has(capability)) continue
    ids.push(capability)
    seen.add(capability)
  }
  for (const row of listVisibleAiGenerations()) {
    const purposeId = row.purposeId
    if (!purposeId || seen.has(purposeId) || !isLocalCapability(purposeId)) continue
    if (!capabilityHasHubTitle(purposeId)) continue
    ids.push(purposeId)
    seen.add(purposeId)
  }
  return ids
}

export function isHubCapabilityId(value: unknown): value is LlmCapabilityId {
  return (
    typeof value === 'string' &&
    hubListedCapabilityIds().includes(value as LlmCapabilityId)
  )
}

export function aiHubSourceProviders(
  settings: ApiSettings,
  sources: readonly ListedAiSource[],
): AiProviderConfig[] {
  const registeredKinds = new Set(sources.map((row) => row.kind))
  const out: AiProviderConfig[] = []
  if (registeredKinds.has('pocket_official')) {
    const official = findProvider(settings.providers, POCKET_OFFICIAL_PROVIDER_ID)
    if (official) out.push(official)
  }
  if (registeredKinds.has('byok')) {
    for (const provider of settings.providers) {
      if (isByokHttpProvider(provider)) out.push(provider)
    }
  }
  if (registeredKinds.has('ondevice')) {
    const ondevice = findProvider(settings.providers, ONDEVICE_PROVIDER_ID)
    if (ondevice) out.push(ondevice)
  }
  return out
}

/** Opens 接口设置 for a registered source. Official closed falls through to BYOK only when that source is registered. */
export function aiHubPurposeSetupTarget(args: {
  currentProviderId: string | null | undefined
  officialChannelOpen: boolean
  hasByokSource: boolean
  primaryByokId: string | undefined
  allowedProviderIds: ReadonlySet<string>
}): string | undefined {
  const current = args.currentProviderId || undefined
  const currentAllowed = Boolean(current && args.allowedProviderIds.has(current))
  const officialBlocked =
    current === POCKET_OFFICIAL_PROVIDER_ID && !args.officialChannelOpen
  if (currentAllowed && !officialBlocked) return current
  if (args.hasByokSource && args.primaryByokId) return args.primaryByokId
  return undefined
}

export function aiHubPurposeRows(settings: ApiSettings, textTier?: 'standard'): AiHubPurposeRow[] {
  const rows: AiHubPurposeRow[] = []
  const configSets = ensureConfigSets(settings)
  let defaultSet = undefined as ReturnType<typeof ensureConfigSets>[string] | undefined
  try {
    const setId = findDefaultConfigSetId(configSets)
    defaultSet = configSets[setId]
  } catch {
    defaultSet = undefined
  }

  for (const capability of hubListedCapabilityIds()) {
    if (!capabilityHasHubTitle(capability)) continue

    let providerId: string | null = null
    let providerName: string | null = null
    let modelId: string | null = null
    let unavailable = false

    if (defaultSet) {
      const tiers = tiersForCapability(capability)
      const firstTier = capability === 'text' && textTier ? textTier : tiers[0]
      if (firstTier) {
        const tierMap = defaultSet.bindings?.[capability] as
          | Record<string, { providerId: string; modelId: string } | null>
          | undefined
        const ref = capability === 'image_generation'
          ? tierMap?.standard ?? tierMap?.economy ?? tierMap?.premium
          : tierMap?.[firstTier]
        if (ref?.providerId && ref.modelId) {
          providerId = ref.providerId
          modelId = ref.modelId
          const provider = findProvider(settings.providers, ref.providerId)
          providerName = provider?.name ?? null
          if (
            provider?.kind === 'pocket_official' ||
            ref.providerId === POCKET_OFFICIAL_PROVIDER_ID
          ) {
            if (!officialNetworkAllowed()) {
              unavailable = true
            }
          }
        }
      }
    }

    rows.push({ capability, providerId, providerName, modelId, unavailable })
  }

  return rows
}

export function bindAiHubPurpose(
  settings: ApiSettings,
  capability: LlmCapabilityId,
  providerId: string,
  modelId: string,
): ApiSettings {
  const ref = { providerId, modelId }
  if (capability === 'text') {
    const next = applyLocalDialogueBinding(settings, ref)
    if (next === settings || !next.configSets) return settings
    const sets = next.configSets
    const id = findDefaultConfigSetId(sets)
    const set = sets[id]!
    const previous = ownChatConnection(settings)
    const bindings = { ...set.bindings }
    if (!bindings.chat?.standard && previous) {
      bindings.chat = { ...bindings.chat, standard: previous.binding }
    }
    return {
      ...next,
      configSets: { ...sets, [id]: { ...set, bindings, dialogueChoice: next.effortBindings.standard } },
    }
  }
  let next = settings
  for (const tier of tiersForCapability(capability)) {
    next = applyLocalSlotBinding(next, capability, tier, ref)
  }
  return next
}
