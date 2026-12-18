/**
 * Work the first-run login gate used to do. Call after any later sign-in
 * so skippers pick up official AI and cloud speech without a second tour.
 *
 * Own-key first-run turns 自备密钥 on. A later session still adopts official
 * for empty bindings; a filled own-key stays. No key → close 自备密钥 so
 * official is the daily path.
 */
import type { ApiSettings } from '../../types'
import { applyPreferCloudSpeechAfterLogin } from '../capability/hostAiPath.ts'
import { isByokUiEnabled, setByokUiEnabled } from '../cloud/byokUi.ts'
import { prefersOfficialCloud } from '../cloud/preferOfficialCloud.ts'
import { adoptOfficialAiIfNeeded } from '../llm/officialCatalog.ts'
import { loadSettings, saveSettings } from '../settings.ts'
import {
  hasSavedSpeechIoPrefs,
  isSpeechIoAsked,
  settleSpeechIoFirstRun,
} from '../speech/ioPrefs.ts'
import { hasSavedOwnAiKey } from './connect.ts'

export function applySpeechIoCatchUp(): boolean {
  if (isSpeechIoAsked() || hasSavedSpeechIoPrefs()) return false
  settleSpeechIoFirstRun('text')
  return true
}

export function applyOfficialCatchUp(
  settings: ApiSettings,
  byokUiEnabled: boolean,
  preferOfficial = true,
): { settings: ApiSettings; byokUiEnabled: boolean } {
  if (!preferOfficial) {
    return {
      settings,
      byokUiEnabled: hasSavedOwnAiKey(settings) ? true : byokUiEnabled,
    }
  }
  const next = adoptOfficialAiIfNeeded(settings, { byokUiEnabled: false })
  return {
    settings: next,
    byokUiEnabled: hasSavedOwnAiKey(next) ? byokUiEnabled : false,
  }
}

export async function applyAfterCloudSession(): Promise<ApiSettings> {
  const { getServiceProfile } = await import('../cloud/serviceProfile.ts')
  if (getServiceProfile() === 'selfhost') {
    try {
      const { cloudGetMe } = await import('../cloud/index.ts')
      await cloudGetMe()
    } catch {
      /* catalog optional */
    }
    return loadSettings()
  }
  let me: { plan?: string } | null = null
  try {
    const { cloudGetMe } = await import('../cloud/index.ts')
    me = await cloudGetMe()
  } catch {
    /* catalog optional */
  }
  if (me?.plan) {
    const { attachHostedMineFromOfficial } = await import('../cloud/hostedMine.ts')
    await attachHostedMineFromOfficial({ plan: me.plan })
  }

  try {
    const { isExperienceImproveEnabled } = await import(
      '../cloud/serviceProfile.ts'
    )
    if (isExperienceImproveEnabled()) {
      const { cloudGrantDiagnosticConsent } = await import('../cloud/index.ts')
      await cloudGrantDiagnosticConsent()
    }
  } catch {
    /* stub / offline — local switch stays; retry on next sign-in */
  }

  try {
    const { isSessionDetailsEnabled } = await import(
      '../cloud/serviceProfile.ts'
    )
    if (isSessionDetailsEnabled()) {
      const { cloudGrantSessionDetailsConsent } = await import(
        '../cloud/index.ts'
      )
      await cloudGrantSessionDetailsConsent()
    }
  } catch {
    /* stub / offline — local switch stays; retry on next sign-in */
  }

  const preferOfficial = prefersOfficialCloud()
  const settled = applyOfficialCatchUp(
    loadSettings(),
    isByokUiEnabled(),
    preferOfficial,
  )
  saveSettings(settled.settings)
  if (settled.byokUiEnabled !== isByokUiEnabled()) {
    setByokUiEnabled(settled.byokUiEnabled)
  }
  applyPreferCloudSpeechAfterLogin()
  applySpeechIoCatchUp()

  try {
    await syncOfficialSpeechAfterLogin()
  } catch {
    /* gateway / host speech optional after login */
  }
  return settled.settings
}

export async function syncOfficialSpeechAfterLogin(
  deps: {
    ensurePaired?: () => Promise<void>
    syncSpeech?: () => Promise<unknown>
    syncWebSearch?: () => Promise<unknown>
  } = {},
): Promise<void> {
  const ensurePaired =
    deps.ensurePaired ??
    (async () => {
      const { ensureGatewayPaired } = await import('../gateway/client.ts')
      await ensureGatewayPaired()
    })
  const syncSpeech =
    deps.syncSpeech ??
    (async () => {
      const { syncHostSpeechToGatewayIfReady } = await import(
        '../gateway/syncSpeech.ts'
      )
      return syncHostSpeechToGatewayIfReady()
    })
  const syncWebSearch =
    deps.syncWebSearch ??
    (async () => {
      const { syncHostWebSearchToGatewayIfReady } = await import(
        '../gateway/syncWebSearch.ts'
      )
      return syncHostWebSearchToGatewayIfReady()
    })
  await ensurePaired()
  await syncSpeech()
  await syncWebSearch()
}
