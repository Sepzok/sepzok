/**
 * One switch for features that otherwise prefer Sepzok Cloud when signed in.
 *
 * Bake: pack env `VITE_PREFER_OFFICIAL_CLOUD` (`0`/`own` or `1`/`cloud`).
 * Unset follows `DEFAULT_AI_PRIORITY`. Vite injects `__PREFER_OFFICIAL_CLOUD__`.
 * Runtime: settings choice (官方云优先 / 自备密钥 优先). Unset follows bake.
 * Welcome order reads the same stored ?? bake value (no session required).
 */
import { explicitDialogueProvider } from '../llm/dialogueChoice.ts'
import { isByokHttpProviderKind } from '../llm/protocolWireRegistry.ts'
import type { AiTransport, ApiSettings } from '../../types.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { isByokShippingAllowed } from './byokUi.ts'
import { officialNetworkAllowed } from './officialNetwork.ts'
import { isCloudBuild } from './commercial-core.ts'
import { getCloudSessionToken, loadCloudUiPrefs } from './prefs.ts'
import {
  getServiceProfile,
  isOfficialAiProviderAvailable,
} from './serviceProfile.ts'
import { PREFER_OFFICIAL_CLOUD_BUILD_DEFAULT } from './preferOfficialCloudDefault.ts'
import { applyOwnPrioritySideEffects } from './ownPrioritySideEffects.ts'

export {
  DEFAULT_AI_PRIORITY,
  PREFER_OFFICIAL_CLOUD_BUILD_DEFAULT,
  resolvePreferOfficialCloudBake,
} from './preferOfficialCloudDefault.ts'
export type { DefaultAiPriority } from './preferOfficialCloudDefault.ts'

const STORAGE_KEY = 'sepzok.cloud.preferOfficial.v1'
export const PREFER_OFFICIAL_CLOUD_CHANGE_EVENT = 'sepzap-prefer-official-cloud'

export type PreferOfficialCloudInput = {
  cloudBuild: boolean
  preferBuild: boolean
  officialProfile: boolean
  cloudEnabled: boolean
  hasSession: boolean
  stored: boolean | null
}

function readVitePreferFlag(): boolean | null {
  try {
    const env = (import.meta as ImportMeta & { env?: Record<string, unknown> })
      .env?.VITE_PREFER_OFFICIAL_CLOUD
    if (env === '0' || env === 'false') return false
    if (env === '1' || env === 'true') return true
  } catch {
    /* ignore */
  }
  try {
    if (typeof __PREFER_OFFICIAL_CLOUD__ === 'boolean') {
      return __PREFER_OFFICIAL_CLOUD__
    }
  } catch {
    /* ignore */
  }
  return null
}

function liveCloudBuild(): boolean {
  try {
    if (typeof __POCKET_CLOUD_BUILD__ === 'boolean') return __POCKET_CLOUD_BUILD__
  } catch {
    /* ignore */
  }
  try {
    const base = (
      import.meta as ImportMeta & { env?: Record<string, unknown> }
    ).env?.VITE_CLOUD_API_BASE
    if (typeof base === 'string' && Boolean(base.trim())) return true
  } catch {
    /* ignore */
  }
  return isCloudBuild()
}

/** Whether this package prefers Sepzok Cloud when the user is signed in. */
export function isPreferOfficialCloudBuild(): boolean {
  return readVitePreferFlag() ?? PREFER_OFFICIAL_CLOUD_BUILD_DEFAULT
}

export function readStoredPreferOfficialCloud(): boolean | null {
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (raw === '1') return true
    if (raw === '0') return false
    return null
  } catch {
    return null
  }
}

function emitPreferOfficialCloudChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(PREFER_OFFICIAL_CLOUD_CHANGE_EVENT))
}

export function subscribePreferOfficialCloud(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(PREFER_OFFICIAL_CLOUD_CHANGE_EVENT, listener)
  return () =>
    window.removeEventListener(PREFER_OFFICIAL_CLOUD_CHANGE_EVENT, listener)
}

/** Persist the settings choice. Null stored value follows bake default. */
export function setPreferOfficialCloudEnabled(on: boolean): void {
  const forceOfficial = !isByokShippingAllowed()
  const next = forceOfficial ? true : on
  try {
    hostStorageSet(STORAGE_KEY, next ? '1' : '0')
  } catch {
    /* ignore */
  }
  emitPreferOfficialCloudChanged()
  if (!next) applyOwnPrioritySideEffects()
}

export function resolvePreferOfficialCloud(
  input: PreferOfficialCloudInput,
): boolean {
  if (!input.cloudBuild || !input.officialProfile) return false
  if (!input.cloudEnabled || !input.hasSession) return false
  if (input.stored === false) return false
  if (input.stored === true) return true
  return input.preferBuild
}

export type OfficialCloudPriority = 'official' | 'own'

/**
 * Welcome + settings choice. Stored value wins; otherwise the bake default.
 * Does not require a session — first-run happens before sign-in.
 */
export function resolvePreferOfficialCloudPriority(
  input: Pick<
    PreferOfficialCloudInput,
    'cloudBuild' | 'officialProfile' | 'preferBuild' | 'stored'
  >,
): OfficialCloudPriority {
  if (!input.cloudBuild || !input.officialProfile) return 'own'
  if (input.stored === false) return 'own'
  if (input.stored === true) return 'official'
  return input.preferBuild ? 'official' : 'own'
}

function liveInput(overrides: Partial<PreferOfficialCloudInput> = {}): PreferOfficialCloudInput {
  const profile = getServiceProfile()
  const prefs = loadCloudUiPrefs()
  return {
    cloudBuild: liveCloudBuild(),
    preferBuild: isPreferOfficialCloudBuild(),
    officialProfile: profile === 'official',
    cloudEnabled: profile !== 'offline' && prefs.enabled === true,
    hasSession: Boolean(getCloudSessionToken()),
    stored: readStoredPreferOfficialCloud(),
    ...overrides,
  }
}

/** Effective routing: dual-path features should use Sepzok Cloud. */
export function prefersOfficialCloud(
  overrides: Partial<PreferOfficialCloudInput> = {},
): boolean {
  const input = liveInput(overrides)
  // Packages that cannot store an own key have no "own" choice. Bake and a
  // leftover stored off must not keep chat on the own-key path.
  if (!isByokShippingAllowed()) {
    if (!input.cloudBuild || !input.officialProfile) return false
    if (!input.cloudEnabled || !input.hasSession) return false
    return true
  }
  return resolvePreferOfficialCloud(input)
}

/** Settings choice + welcome: stored ?? bake, no session required. */
export function preferOfficialCloudPriority(
  overrides: Partial<PreferOfficialCloudInput> = {},
): OfficialCloudPriority {
  if (!isByokShippingAllowed()) return 'official'
  return resolvePreferOfficialCloudPriority(liveInput(overrides))
}

export function welcomePrefersOfficialCloud(
  overrides: Partial<PreferOfficialCloudInput> = {},
): boolean {
  return preferOfficialCloudPriority(overrides) === 'official'
}

/** Switch UI: explicit store, else bake default. */
export function preferOfficialCloudSwitchChecked(
  overrides: Partial<PreferOfficialCloudInput> = {},
): boolean {
  return welcomePrefersOfficialCloud(overrides)
}

function hasOwnAiKey(
  settings: Pick<ApiSettings, 'providers' | 'apiKey'>,
): boolean {
  const keyed = (settings.providers || []).some(
    (p) =>
      p.id !== 'pocket_official' &&
      isByokHttpProviderKind(p.kind) &&
      Boolean(p.apiKey?.trim()),
  )
  if (keyed) return true
  return Boolean(settings.apiKey?.trim())
}

/**
 * Call-time transport under 官方云优先 / 自备密钥 优先.
 *
 * Own-first with a saved key → BYOK (do not keep leftover official).
 * Own-first, no key, still signed in with stored `pocket_proxy` → keep
 * official (secondary path; settings copy says login still works).
 * Own-first, no key, no official session → on-device. Never invent
 * `pocket_proxy` when the stored transport is not already official.
 * No official network → BYOK when the edition allows it, otherwise on-device.
 */
export function effectiveAiTransport(
  settings: Pick<ApiSettings, 'aiTransport' | 'providers' | 'apiKey' | 'configSets' | 'capability'>,
  prefer = prefersOfficialCloud(),
  officialAvailable = isOfficialAiProviderAvailable(),
  networkAllowed = officialNetworkAllowed(),
): AiTransport {
  const byokAllowed = isByokShippingAllowed()
  const raw = settings.aiTransport
  if (raw === 'off' || raw === 'ondevice') return raw
  if (!networkAllowed) return byokAllowed ? 'byok' : 'ondevice'
  if (raw === 'pocket_proxy') {
    if (explicitDialogueProvider(settings) === 'pocket_official') return 'pocket_proxy'
    if (prefer) return 'pocket_proxy'
    if (byokAllowed && hasOwnAiKey(settings)) return 'byok'
    if (officialAvailable) return 'pocket_proxy'
    return 'ondevice'
  }
  if (!byokAllowed) {
    if (officialAvailable) return 'pocket_proxy'
    return 'ondevice'
  }
  return 'byok'
}

export function withEffectiveAiTransport<
  T extends Pick<ApiSettings, 'aiTransport' | 'providers' | 'apiKey' | 'configSets' | 'capability'>,
>(
  settings: T,
  prefer = prefersOfficialCloud(),
  officialAvailable = isOfficialAiProviderAvailable(),
  networkAllowed = officialNetworkAllowed(),
): T {
  return {
    ...settings,
    aiTransport: effectiveAiTransport(
      settings,
      prefer,
      officialAvailable,
      networkAllowed,
    ),
  }
}

export type AiChannelId = 'byok' | 'official' | 'ondevice'

/** Model-channel order. Own-first lists bring-your-own before Sepzok official. */
export function aiChannelOrder(
  overrides: Partial<PreferOfficialCloudInput> = {},
): AiChannelId[] {
  const byokAllowed = isByokShippingAllowed()
  if (preferOfficialCloudPriority(overrides) === 'own' && byokAllowed) {
    return ['byok', 'official', 'ondevice']
  }
  if (byokAllowed) return ['official', 'byok', 'ondevice']
  return ['official', 'ondevice']
}

/** One-time BYOK→official migration runs only while official cloud is the priority. */
export function shouldMigrateBindingsToOfficial(
  overrides: Partial<PreferOfficialCloudInput> = {},
): boolean {
  return preferOfficialCloudPriority(overrides) === 'official'
}

export type SpeechSetupOffer = 'download' | 'login'

/** What to show when speech is not ready. Local tools download; otherwise sign-in. */
export function speechSetupOffer(localTools: boolean): SpeechSetupOffer {
  return localTools ? 'download' : 'login'
}

export function hasCreateWriter(input: {
  hasSession: boolean
  hasOwnKey: boolean
  onDeviceReady: boolean
}): boolean {
  return input.hasSession || input.hasOwnKey || input.onDeviceReady
}

