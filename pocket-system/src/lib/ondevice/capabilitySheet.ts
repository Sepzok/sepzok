import { shouldOfferHostCapabilitySheet } from '../capability/hostAiPath.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

export type CapabilitySheetFocus = 'asr' | 'tts' | 'chat'

const DISMISSED_KEY = 'sepzok.capabilitySheet.dismissed'

type Listener = (open: boolean, focus: CapabilitySheetFocus) => void

let listener: Listener | null = null

export function bindHostCapabilitySheet(fn: Listener | null): void {
  listener = fn
}

export function isHostCapabilitySheetDismissed(): boolean {
  return hostStorageGet(DISMISSED_KEY) === '1'
}

export function markHostCapabilitySheetDismissed(): void {
  hostStorageSet(DISMISSED_KEY, '1')
}

export function resetHostCapabilitySheetDismissedForTests(): void {
  hostStorageRemove(DISMISSED_KEY)
}

export function requestHostCapabilitySheet(
  focus: CapabilitySheetFocus = 'asr',
): void {
  listener?.(true, focus)
}

export function closeHostCapabilitySheet(): void {
  markHostCapabilitySheetDismissed()
  listener?.(false, 'asr')
}

/** Hold-release offer. Explicit Settings / probe.openSheet still call request. */
export function maybeOfferHostCapabilitySheetAfterHold(
  focus: CapabilitySheetFocus = 'asr',
): boolean {
  if (isHostCapabilitySheetDismissed()) return false
  if (!shouldOfferHostCapabilitySheet()) return false
  requestHostCapabilitySheet(focus)
  return true
}
