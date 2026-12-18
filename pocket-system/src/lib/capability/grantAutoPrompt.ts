/**
 * Auto grant sheet on Studio / Run open vs on-demand waitForAppGrant.
 * Cancel on the auto sheet must not loop; invoke can still ask once.
 *
 * Capabilities come only from the app's declared requestedCapabilities; nothing
 * is read from source. The auto sheet lists the rows that are not `optional`, so
 * speech behind an in-app switch is declared `optional` and asks on first use.
 */

import type { CapabilityRequest, PocketApp } from '../../types.ts'

const dismissedAuto = new Set<string>()

export function noteGrantAutoPromptDismissed(appId: string): void {
  const id = String(appId || '').trim()
  if (!id) return
  dismissedAuto.add(id)
}

export function clearGrantAutoPromptDismissed(appId: string): void {
  const id = String(appId || '').trim()
  if (!id) return
  dismissedAuto.delete(id)
}

/** Studio / Run load path only — not waitForAppGrant. */
export function shouldAutoShowCapabilityGrant(appId: string): boolean {
  const id = String(appId || '').trim()
  if (!id) return false
  return !dismissedAuto.has(id)
}

/**
 * Declarations for the open-auto grant sheet: declared rows that are not
 * `optional`. null / [] = nothing declared.
 */
export function declaredRequestsForAutoCapabilityGrant(
  app: Pick<PocketApp, 'requestedCapabilities'>,
): CapabilityRequest[] {
  const caps = app.requestedCapabilities
  if (caps == null) return []
  if (!Array.isArray(caps)) return []
  return caps.filter((req) => !req.optional)
}

export function resetGrantAutoPromptForTests(): void {
  dismissedAuto.clear()
}
