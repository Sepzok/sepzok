import type { HostContribution } from '../contributions.ts'
import { HOST_PLUGIN_UNITS } from '../hostPlugins.assembled.ts'
import { capabilityOn } from '../query.ts'

function unitContributions(
  unit: (typeof HOST_PLUGIN_UNITS)[number],
): HostContribution[] {
  const pluginRows = (
    unit.plugin as { contributions?: HostContribution[] }
  ).contributions
  return [...(unit.registration.contributions ?? []), ...(pluginRows ?? [])]
}

/** Compile-time bundle includes a devices settings section. */
export function channelOffersDeviceSettingsSection(): boolean {
  for (const unit of HOST_PLUGIN_UNITS) {
    for (const row of unitContributions(unit)) {
      if (
        row.point === 'settings.section' &&
        row.settingsSection?.group === 'devices'
      ) {
        return true
      }
    }
  }
  return false
}

/**
 * The channel bundle lists this AI purpose and the capability is on,
 * or the contribution is visible as soon as the unit is registered.
 * Does not wait for plugin apply.
 */
export function channelBundledGenerationPurpose(purposeId: string): boolean {
  for (const unit of HOST_PLUGIN_UNITS) {
    for (const row of unitContributions(unit)) {
      if (row.point !== 'ai.generation') continue
      const generation = row.aiGeneration
      if (!generation || generation.purposeId !== purposeId) continue
      if (generation.visibleWhenRegistered) return true
      if (generation.capabilityId && capabilityOn(generation.capabilityId)) {
        return true
      }
    }
  }
  return false
}

export type BundledEngineSlot = {
  id: string
  titleKey: string
  order: number
}

/** Engine rows baked into this bundle, in contribution order. */
export function bundledOnDeviceEngineSlots(): BundledEngineSlot[] {
  const slots: BundledEngineSlot[] = []
  const seen = new Set<string>()
  for (const unit of HOST_PLUGIN_UNITS) {
    for (const row of unitContributions(unit)) {
      if (row.point !== 'ondevice.engine') continue
      const engine = row.onDeviceEngine
      if (!engine?.packId || !engine.titleKey) continue
      if (seen.has(engine.packId)) continue
      seen.add(engine.packId)
      slots.push({
        id: engine.packId,
        titleKey: engine.titleKey,
        order: row.order ?? 100,
      })
    }
  }
  slots.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  return slots
}
