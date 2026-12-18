import { CLOUD_BACKUP_AVAILABLE } from './backupAvailability.ts'

/**
 * Official-host matching. The suffix list is supplied by the caller.
 * Open channels pass an empty list. The shelf plugin passes its own list.
 *
 * `__POCKET_CLOUD_BUILD__` is the compile flag for official hosts. Missing or
 * any value other than boolean true means those hosts are removed. A test that
 * needs the allowed path sets the flag to true.
 */

const OFFICIAL_SETTINGS_PAGES = new Set([
  'online-account',
  'online-connection',
  'online-pair-inbox',
  'online-legal',
  'online-app-backup',
  'online-privacy',
  'online-experience',
  'online-uploads',
  'online-data',
  'online-journal',
  'online-official-features',
  'account-cloud',
])

export function officialNetworkAllowed(): boolean {
  if (typeof __POCKET_CLOUD_BUILD__ === 'boolean') return __POCKET_CLOUD_BUILD__
  const flag = (globalThis as { __POCKET_CLOUD_BUILD__?: unknown }).__POCKET_CLOUD_BUILD__
  return flag === true
}

export function isSepzokOfficialHost(hostname: string, suffixes: readonly string[]): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.+$/, '')
  if (!host) return false
  return suffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
}

export function isSepzokOfficialUrl(url: string, suffixes: readonly string[]): boolean {
  const raw = url.trim()
  if (!raw) return false
  try {
    return isSepzokOfficialHost(new URL(raw).hostname, suffixes)
  } catch {
    return false
  }
}

export function allowOfficialHostUrl(
  url: string,
  suffixes: readonly string[],
  allowed = officialNetworkAllowed(),
): string {
  const raw = url.trim()
  if (!raw) return ''
  if (allowed) return raw
  if (isSepzokOfficialUrl(raw, suffixes)) return ''
  return raw
}

export function dropBlockedOfficialUrls(
  urls: readonly string[],
  suffixes: readonly string[],
  allowed = officialNetworkAllowed(),
): string[] {
  const out: string[] = []
  for (const url of urls) {
    const kept = allowOfficialHostUrl(url, suffixes, allowed)
    if (kept) out.push(kept)
  }
  return out
}

export function officialSettingsPageBlocked(
  page: string,
  allowed = officialNetworkAllowed(),
): boolean {
  if (page === 'online-app-backup' && !CLOUD_BACKUP_AVAILABLE) return true
  return !allowed && OFFICIAL_SETTINGS_PAGES.has(page)
}

export function settingsPageWithoutOfficialAccount(
  page: string,
  allowed = officialNetworkAllowed(),
): string {
  return officialSettingsPageBlocked(page, allowed) ? 'ai' : page
}
