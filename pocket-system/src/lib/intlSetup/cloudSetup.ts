import { officialNetworkAllowed } from '../cloud/officialNetwork.ts'
import { getBackendSessionToken } from '../cloud/backendSessions.ts'
import { isCloudEnabled } from '../cloud/commercial-core.ts'
import { getCloudSessionToken } from '../cloud/prefs.ts'
import { setPreferOfficialCloudEnabled } from '../cloud/preferOfficialCloud.ts'
import {
  listSelfhostServers,
  selfhostBackendId,
} from '../cloud/serviceProfile.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import type { SettingsPage } from '../settingsNav.ts'

export const INTL_CLOUD_SETUP_DISMISS_KEY = 'sepzok.intl.cloudSetup.dismissed.v1'
export const INTL_CLOUD_SETUP_KEY = 'sepzok.intl.cloudSetup.v1'

/** Official only —「我的服务」URL connect retired (peer claim is the product path). */
export const CLOUD_SETUP_OPTIONS = ['official'] as const

export type CloudSetupOption = (typeof CLOUD_SETUP_OPTIONS)[number]

export function isCloudSetupOption(value: unknown): value is CloudSetupOption {
  return (
    typeof value === 'string' &&
    (CLOUD_SETUP_OPTIONS as readonly string[]).includes(value)
  )
}

export function readCloudSetupDismissed(): boolean {
  try {
    return hostStorageGet(INTL_CLOUD_SETUP_DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissCloudSetup(): void {
  if (typeof localStorage === 'undefined') {
    throw new Error('localStorage unavailable; cannot skip cloud setup')
  }
  hostStorageSet(INTL_CLOUD_SETUP_DISMISS_KEY, '1')
}

export function readCloudSetupChoice(): CloudSetupOption | null {
  try {
    const raw = hostStorageGet(INTL_CLOUD_SETUP_KEY)
    // Legacy mine → treat as unset so the sheet can offer official again.
    if (raw === 'mine') {
      hostStorageRemove(INTL_CLOUD_SETUP_KEY)
      return null
    }
    return isCloudSetupOption(raw) ? raw : null
  } catch {
    return null
  }
}

/** Persist cloud pick. Official turns prefer-official on; does not set AI devSetup. */
export function applyCloudSetup(id: string): void {
  if (!isCloudSetupOption(id)) {
    throw new Error(`unknown cloud setup: ${id}`)
  }
  if (typeof localStorage === 'undefined') {
    throw new Error('localStorage unavailable; cannot save cloud setup')
  }
  hostStorageSet(INTL_CLOUD_SETUP_KEY, id)
  hostStorageRemove(INTL_CLOUD_SETUP_DISMISS_KEY)
  setPreferOfficialCloudEnabled(id === 'official')
}

export function settingsPageForCloudSetup(_id: CloudSetupOption): SettingsPage {
  return 'online-account'
}

/** Same access rule as the cloud home panel. */
export function readCloudHomeAccess(): boolean {
  if (isCloudEnabled() && getCloudSessionToken()) return true
  for (const server of listSelfhostServers()) {
    if (getBackendSessionToken(selfhostBackendId(server.id))) return true
  }
  return false
}

/** Create: picking a network capability without cloud access. e2e: cloud-setup=1. */
export function shouldOfferCloudSetupAtCreate(input?: {
  dismissed?: boolean
  hasAccess?: boolean
  query?: string | null
  forceQuery?: boolean
}): boolean {
  if (!officialNetworkAllowed()) return false
  let query: string | null = input?.query ?? null
  if (query === undefined || query === null) {
    try {
      query = new URLSearchParams(window.location.search).get('cloud-setup')
    } catch {
      query = null
    }
  }
  const force =
    input?.forceQuery === true ||
    (typeof import.meta !== 'undefined' &&
      import.meta.env?.DEV === true &&
      query === '1')
  if (force) return true

  const dismissed =
    input?.dismissed !== undefined ? input.dismissed : readCloudSetupDismissed()
  if (dismissed) return false
  const hasAccess =
    input?.hasAccess !== undefined ? input.hasAccess : readCloudHomeAccess()
  if (hasAccess) return false
  return true
}
