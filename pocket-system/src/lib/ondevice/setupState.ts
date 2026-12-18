import type { AppView } from '../../types.ts'
import { canUseOnDeviceLlm } from '../llm/ondevice/infer.ts'
import { isOnDeviceModelId } from '../llm/ondevice/ids.ts'
import {
  loadOnDeviceLlmPrefs,
  ONDEVICE_IMPORTED_MODEL_ID,
} from '../llm/ondevice/prefs.ts'
import { canUseOnDeviceSpeechInfer } from '../speech/speechBridge.generated.ts'
import { loadSpeechOnDevicePrefs } from '../speech/speechBridge.generated.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

const STORAGE_KEY = 'sepzok.ondevice.setup.v1'
export const ONDEVICE_SETUP_CHANGE_EVENT = 'pocket-ondevice-setup-changed'

export type OnDeviceSetupPrefs = {
  settled: boolean
}

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ONDEVICE_SETUP_CHANGE_EVENT))
}

function readRaw(): Partial<OnDeviceSetupPrefs> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Partial<OnDeviceSetupPrefs>
  } catch {
    return {}
  }
}

export function normalizeOnDeviceSetupPrefs(
  raw: Partial<OnDeviceSetupPrefs> = {},
): OnDeviceSetupPrefs {
  return {
    settled: raw.settled === true,
  }
}

export function loadOnDeviceSetupPrefs(): OnDeviceSetupPrefs {
  return normalizeOnDeviceSetupPrefs(readRaw())
}

export function isOnDeviceSetupSettled(): boolean {
  return loadOnDeviceSetupPrefs().settled
}

export function markOnDeviceSetupSettled(): OnDeviceSetupPrefs {
  const next = normalizeOnDeviceSetupPrefs({ settled: true })
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(STORAGE_KEY, JSON.stringify(next))
  }
  emit()
  return next
}

export function shouldShowOnDeviceSetup(input: {
  android: boolean
  settled: boolean
  installedSpeechIds: string[]
  installedSlmIds: string[]
}): boolean {
  if (!input.android || input.settled) return false
  return (
    input.installedSpeechIds.length === 0 && input.installedSlmIds.length === 0
  )
}

function installedSpeechIds(): string[] {
  return loadSpeechOnDevicePrefs().installedPackIds
}

function installedSlmIds(): string[] {
  return loadOnDeviceLlmPrefs().installedModelIds.filter(
    (id) => isOnDeviceModelId(id) || id === ONDEVICE_IMPORTED_MODEL_ID,
  )
}

export function canUseOnDeviceSetup(): boolean {
  return canUseOnDeviceSpeechInfer() || canUseOnDeviceLlm()
}

export function readShouldShowOnDeviceSetup(): boolean {
  return shouldShowOnDeviceSetup({
    android: canUseOnDeviceSetup(),
    settled: isOnDeviceSetupSettled(),
    installedSpeechIds: installedSpeechIds(),
    installedSlmIds: installedSlmIds(),
  })
}

/** Welcome pop is retired. Cold start goes home; login is a separate boot check. */
export function resolvePostWelcomeView(): AppView {
  return 'scene'
}
