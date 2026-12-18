/**
 * Device-slot catalog joined with picker titles.
 * Policy fields come only from capabilityKernel/registry-v2.json.
 */
import type { HostCapabilitySlot } from './hostCapabilitySlotIds.ts'
import { CAPABILITY_REGISTRY, capabilityRow } from './capabilityKernel/registry.ts'
import type { ConsentLevel, DeliveryHome, RouteStrategy } from './capabilityKernel/contract.ts'
import { hostSlotTitle } from './hostSlotTitles.ts'

export type HostSlotStrategy = RouteStrategy
export type HostSlotTransport = 'rpc' | 'session' | 'todo'

export type HostSlotCatalogEntry = {
  slot: string
  strategy: HostSlotStrategy
  transport: HostSlotTransport
  consent: ConsentLevel
  delivery: DeliveryHome
  /** i18n key for picker title (zh+en). */
  titleKey: string
}

function toEntry(id: string): HostSlotCatalogEntry {
  const row = capabilityRow(id)
  if (!row) throw new Error(`未知能力席位：${id}`)
  return {
    slot: row.id,
    strategy: row.route,
    transport: row.transport,
    consent: row.consent,
    delivery: row.delivery,
    titleKey: hostSlotTitle(row.id).titleKey,
  }
}

/** Product slots only — admin load/download/unload stay on local engines. */
export const HOST_SLOT_CATALOG: Record<HostCapabilitySlot, HostSlotCatalogEntry> =
  Object.fromEntries(CAPABILITY_REGISTRY.map((row) => [row.id, toEntry(row.id)])) as Record<
    HostCapabilitySlot,
    HostSlotCatalogEntry
  >

const extraSlots = new Map<string, HostSlotCatalogEntry>()

/** Test rows until fixture registries replace this map. */
export function registerExtraHostSlot(entry: HostSlotCatalogEntry): void {
  extraSlots.set(entry.slot, entry)
}

export function resetExtraHostSlots(): void {
  extraSlots.clear()
}

export function hostSlotCatalogEntry(slot: string): HostSlotCatalogEntry {
  const extra = extraSlots.get(slot)
  if (extra) return extra
  return toEntry(slot)
}
