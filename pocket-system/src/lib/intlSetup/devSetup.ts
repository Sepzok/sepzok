import { officialNetworkAllowed } from '../cloud/officialNetwork.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import { setPreferOfficialCloudEnabled } from '../cloud/preferOfficialCloud.ts'
import { byokCapabilityOn } from '../distribution/mode.ts'
import type { SettingsPage } from '../settingsNav.ts'

export const INTL_DEV_SETUP_KEY = 'sepzok.intl.devSetup.v1'
/** Create (or legacy first-run) skipped the AI where-to-build sheet. */
export const INTL_DEV_SETUP_DISMISS_KEY = 'sepzok.intl.devSetup.dismissed.v1'

/** Display order elsewhere: phone → computer → official. */
export const INTL_DEV_SETUPS = ['phone', 'computer', 'official'] as const

export type IntlDevSetup = (typeof INTL_DEV_SETUPS)[number]

export function isIntlDevSetup(value: unknown): value is IntlDevSetup {
  return (
    typeof value === 'string' &&
    (INTL_DEV_SETUPS as readonly string[]).includes(value)
  )
}

/**
 * Choices this build offers. The own-key (phone) choice exists only where
 * `ai.byok` ships; official builds show computer and official only.
 */
export function intlDevSetupOptions(): readonly IntlDevSetup[] {
  return INTL_DEV_SETUPS.filter(id => {
    if (id === 'phone') return byokCapabilityOn()
    if (id === 'official') return officialNetworkAllowed()
    return true
  })
}

export function readIntlDevSetup(): IntlDevSetup | null {
  try {
    const raw = hostStorageGet(INTL_DEV_SETUP_KEY)
    // Legacy「我的服务」choice → official (commercial no longer offers mine).
    if (raw === 'mine' && officialNetworkAllowed()) {
      hostStorageSet(INTL_DEV_SETUP_KEY, 'official')
      setPreferOfficialCloudEnabled(true)
      return 'official'
    }
    // A stored choice this build no longer offers reads as unset.
    if (!isIntlDevSetup(raw) || !intlDevSetupOptions().includes(raw)) return null
    return raw
  } catch {
    return null
  }
}

export function readIntlDevSetupDismissed(): boolean {
  try {
    return hostStorageGet(INTL_DEV_SETUP_DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissIntlDevSetup(): void {
  if (typeof localStorage === 'undefined') {
    throw new Error('localStorage unavailable; cannot skip dev setup')
  }
  hostStorageSet(INTL_DEV_SETUP_DISMISS_KEY, '1')
}

export function settingsPageForIntlDevSetup(id: IntlDevSetup): SettingsPage {
  switch (id) {
    case 'phone':
      return 'ai'
    case 'computer':
      return 'gateway-pair'
    case 'official':
      return 'online-account'
  }
}

/** Create starts in the studio. This does not open a sheet. */
export function openCreateDevFormIfOffered(): boolean {
  return false
}

/** Create starts in the studio. A query flag does not reopen a picker. */
export function shouldOfferDevFormAtCreate(): boolean {
  return false
}

/** Persist the choice. Only Sepzok cloud turns official priority on. */
export function applyIntlDevSetup(id: string): void {
  if (!isIntlDevSetup(id) || !intlDevSetupOptions().includes(id)) {
    throw new Error(`unknown intl dev setup: ${id}`)
  }
  if (typeof localStorage === 'undefined') {
    throw new Error('localStorage unavailable; cannot save dev setup')
  }
  hostStorageSet(INTL_DEV_SETUP_KEY, id)
  hostStorageRemove(INTL_DEV_SETUP_DISMISS_KEY)
  setPreferOfficialCloudEnabled(id === 'official')
}
