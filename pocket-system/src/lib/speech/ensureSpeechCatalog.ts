import { fetchSpeechCatalog, isCloudEnabled } from '../cloud/index.ts'
import { getCloudSessionToken } from '../cloud/prefs.ts'
import { readHostSpeechAsrPath } from '../capability/hostAiPath.ts'
import { ensureGatewayFiber, ensureHostPluginFetch } from '../capability/index.ts'
import { loadSpeechOnDevicePrefs } from './speechBridge.generated.ts'

let inFlight: Promise<void> | null = null

function currentSpeechPath() {
  return readHostSpeechAsrPath(loadSpeechOnDevicePrefs(), {
    hasSession: Boolean(getCloudSessionToken()),
  })
}

/**
 * First voice input / mic / first-run speak — pull speech catalog once.
 * Not scheduled on cold boot.
 */
export function ensureSpeechCatalog(): Promise<void> {
  ensureGatewayFiber()
  void ensureHostPluginFetch()
  if (inFlight) return inFlight
  inFlight = (async () => {
    const path = currentSpeechPath()
    if (path === 'ondevice' || path === 'none' || !isCloudEnabled()) return
    try {
      await fetchSpeechCatalog()
    } catch {
      /* catalog stays unavailable until a later refresh */
    }
  })()
  return inFlight
}

export function resetEnsureSpeechCatalogForTests(): void {
  inFlight = null
}
