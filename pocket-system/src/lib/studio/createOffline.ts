/**
 * App create while the host is offline: use an installed Studio on-device model.
 * Do not treat navigator.onLine as the only gate.
 */
import {
  effectiveAiTransport,
  prefersOfficialCloud,
} from '../cloud/preferOfficialCloud.ts'
import { getCloudSessionToken } from '../cloud/prefs.ts'
import { loadEffortPreference } from '../agent/effortTier.ts'
import { bindTextOnDevice } from '../llm/languageSlots.ts'
import {
  isMinicpmOnDeviceModel,
  isStudioOnDeviceModel,
} from '../llm/ondevice/catalog.ts'
import { canUseOnDeviceLlm, listOnDeviceModelsFromNative } from '../llm/ondevice/infer.ts'
import { loadOnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import { officialNetworkAllowed } from '../cloud/officialNetwork.ts'
import { getServiceProfile, resolveServiceApiBase, isOfficialAiProviderAvailable } from '../cloud/serviceProfile.ts'
import { adoptOfficialAiIfNeeded, adoptOwnAiIfOfficialUnavailable } from '../llm/officialCatalog.ts'
import { withResolvedModel } from '../llm/resolveEffortModel.ts'
import { studioWriteTier } from '../llm/slotPrefs.ts'
import type { ApiSettings, EffortModelTier } from '../../types.ts'

export type LocalAppCreateOpts = {
  settings: ApiSettings
  writeTier?: EffortModelTier
  installedModelIds?: readonly string[]
  canUseOnDevice?: boolean
  online?: boolean
  /** Bind a local model even when the host looks online (no cloud/BYOK key). */
  force?: boolean
  /** Override live prefer-cloud / official-session for tests. */
  preferOfficial?: boolean
  officialAvailable?: boolean
  /** Override live cloud session for tests. */
  hasCloudSession?: boolean
}

type ResolveOpts = Pick<
  LocalAppCreateOpts,
  | 'installedModelIds'
  | 'canUseOnDevice'
  | 'online'
  | 'preferOfficial'
  | 'officialAvailable'
  | 'hasCloudSession'
>

export function isHostOnline(online?: boolean): boolean {
  if (typeof online === 'boolean') return online
  return typeof navigator === 'undefined' || navigator.onLine !== false
}

export function installedStudioOnDeviceIds(
  installedModelIds?: readonly string[],
): string[] {
  const raw =
    installedModelIds ??
    [
      ...loadOnDeviceLlmPrefs().installedModelIds,
      ...listOnDeviceModelsFromNative(),
    ]
  return [...new Set(raw.filter((id) => isStudioOnDeviceModel(id)))]
}

/** App create fallback: the short-context studio model. */
export function pickOfflineAppStudioModel(
  installedModelIds: readonly string[],
): string {
  return installedModelIds.find((id) => isMinicpmOnDeviceModel(id)) || ''
}

export function hasLocalAppStudioModel(opts?: {
  installedModelIds?: readonly string[]
  canUseOnDevice?: boolean
}): boolean {
  if (!(opts?.canUseOnDevice ?? canUseOnDeviceLlm())) return false
  return Boolean(pickOfflineAppStudioModel(installedStudioOnDeviceIds(opts?.installedModelIds)))
}

export function canStudioCreateWhileOffline(opts: LocalAppCreateOpts): boolean {
  if (!(opts.canUseOnDevice ?? canUseOnDeviceLlm())) return false
  const writeTier = opts.writeTier ?? studioWriteTier(loadEffortPreference())
  const write = withResolvedModel(opts.settings, writeTier)
  if (write.aiTransport === 'ondevice' && isStudioOnDeviceModel(write.model)) {
    return true
  }
  return Boolean(
    pickOfflineAppStudioModel(installedStudioOnDeviceIds(opts.installedModelIds)),
  )
}

export function studioAppComposerAllowsInput(opts: LocalAppCreateOpts): boolean {
  const writeTier = opts.writeTier ?? studioWriteTier(loadEffortPreference())
  return resolveAppStudioRunSettings(opts.settings, writeTier, opts).ok
}

/** Why app create cannot run right now — null when generation can start. */
export function studioGenerationBlockReason(
  settings: ApiSettings,
  writeTier?: EffortModelTier,
  opts?: ResolveOpts,
): 'need-login' | 'need-key' | null {
  const tier = writeTier ?? studioWriteTier(loadEffortPreference())
  const resolved = resolveAppStudioRunSettings(settings, tier, opts)
  switch (resolved.ok) {
    case true:
      return null
    case false:
      return resolved.reason
  }
}

/** Thrown when generation needs a Sepzok account — UI shows Login, not a reportable error. */
export class StudioNeedLoginError extends Error {
  constructor(message = 'need-login') {
    super(message)
    this.name = 'StudioNeedLoginError'
  }
}

export function isStudioNeedLoginError(err: unknown): boolean {
  if (err instanceof StudioNeedLoginError) return true
  if (err && typeof err === 'object' && (err as { name?: string }).name === 'StudioNeedLoginError') {
    return true
  }
  const raw =
    err instanceof Error
      ? `${err.message}\n${err.stack || ''}`
      : String(err ?? '')
  return (
    /loginRequiredForLlm/i.test(raw) ||
    /使用官方模型前请先登录/.test(raw) ||
    /Sign in before using official model/i.test(raw) ||
    /会话无效或已过期|登录已过期|sessionExpired/i.test(raw)
  )
}

function readHasCloudSession(opts?: ResolveOpts): boolean {
  if (typeof opts?.hasCloudSession === 'boolean') return opts.hasCloudSession
  // Tests often pass officialAvailable as the session stand-in.
  if (opts?.officialAvailable === true) return true
  if (opts?.officialAvailable === false) return false
  return Boolean(getCloudSessionToken())
}

/**
 * Ephemeral settings for this run / oneshot. Does not persist bindings.
 * Returns null when the caller should keep the official / BYOK path.
 */
export function settingsForLocalAppCreate(
  opts: LocalAppCreateOpts,
): ApiSettings | null {
  if (!(opts.canUseOnDevice ?? canUseOnDeviceLlm())) return null
  const writeTier = opts.writeTier ?? studioWriteTier(loadEffortPreference())
  const installed = installedStudioOnDeviceIds(opts.installedModelIds)
  const write = withResolvedModel(opts.settings, writeTier)
  const transport = effectiveAiTransport(
    write,
    opts.preferOfficial,
    opts.officialAvailable,
  )
  if (write.aiTransport === 'ondevice' && isStudioOnDeviceModel(write.model)) {
    return write
  }
  if (transport === 'byok' || transport === 'pocket_proxy') return null
  if (!opts.force && isHostOnline(opts.online)) return null
  const modelId = pickOfflineAppStudioModel(installed)
  if (!modelId) return null
  return withResolvedModel(bindTextOnDevice(opts.settings, modelId), writeTier)
}

export type AppStudioRunSettingsResult =
  | { ok: true; settings: ApiSettings }
  | { ok: false; reason: 'need-key' | 'need-login' }

/**
 * App-create writer for this run. BYOK / official stay on that writer.
 * A guest without a key can sign in on official channels.
 * Official (pocket_proxy) without a session is need-login unless a local model can write.
 */
export function resolveAppStudioRunSettings(
  settings: ApiSettings,
  writeTier: EffortModelTier,
  opts?: ResolveOpts,
): AppStudioRunSettingsResult {
  const canLogin = () => officialNetworkAllowed() && !readHasCloudSession(opts) &&
    (opts?.officialAvailable ?? (getServiceProfile() === 'official' && Boolean(resolveServiceApiBase())))
  let base = settings
  let write = withResolvedModel(base, writeTier)
  const prefer = opts?.preferOfficial ?? prefersOfficialCloud()
  const transport = effectiveAiTransport(
    write,
    prefer,
    opts?.officialAvailable,
  )
  if (transport === 'byok' && write.aiTransport === 'pocket_proxy') {
    base = adoptOwnAiIfOfficialUnavailable(settings, { officialAvailable: false })
    write = withResolvedModel(base, writeTier)
  }
  // Adopt keeps the stored official transport when there is no own key.
  // The effective transport still wins, including when official hosts are off.
  if (write.aiTransport !== transport) {
    write = { ...write, aiTransport: transport }
  }
  if (write.aiTransport === 'byok') {
    if (!write.apiKey?.trim()) {
      if (canLogin()) return { ok: false, reason: 'need-login' }
      if (officialNetworkAllowed() && readHasCloudSession(opts) &&
          (opts?.officialAvailable ?? isOfficialAiProviderAvailable())) {
        const adopted = withResolvedModel(adoptOfficialAiIfNeeded(settings), writeTier)
        if (adopted.aiTransport === 'pocket_proxy') return { ok: true, settings: adopted }
      }
      return { ok: false, reason: 'need-key' }
    }
    return { ok: true, settings: write }
  }
  if (write.aiTransport === 'pocket_proxy') {
    if (!readHasCloudSession(opts)) {
      const local = settingsForLocalAppCreate({
        settings,
        writeTier,
        force: true,
        installedModelIds: opts?.installedModelIds,
        canUseOnDevice: opts?.canUseOnDevice,
        online: opts?.online,
        preferOfficial: prefer,
        officialAvailable: opts?.officialAvailable,
      })
      if (local) return { ok: true, settings: local }
      return { ok: false, reason: canLogin() ? 'need-login' : 'need-key' }
    }
    return { ok: true, settings: write }
  }
  const local = settingsForLocalAppCreate({
    settings,
    writeTier,
    force: true,
    installedModelIds: opts?.installedModelIds,
    canUseOnDevice: opts?.canUseOnDevice,
    online: opts?.online,
    preferOfficial: prefer,
    officialAvailable: opts?.officialAvailable,
  })
  if (local) return { ok: true, settings: local }
  if (canLogin()) return { ok: false, reason: 'need-login' }
  return { ok: false, reason: 'need-key' }
}

// Use the same write binding as the run, including an empty own-key binding
// that becomes an official writer after sign-in.
export function usesOfficialStudioWriter(
  settings: ApiSettings,
  tier = studioWriteTier(loadEffortPreference()),
  opts?: ResolveOpts,
): boolean {
  const result = resolveAppStudioRunSettings(settings, tier, opts)
  return result.ok && result.settings.aiTransport === 'pocket_proxy'
}
