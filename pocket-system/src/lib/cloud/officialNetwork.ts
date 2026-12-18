/**
 * Open-channel official network. Commercial channels replace this module with
 * the shelf plugin, which supplies the host suffix list.
 */
import {
  allowOfficialHostUrl as allowWithSuffixes,
  dropBlockedOfficialUrls as dropWithSuffixes,
  isSepzokOfficialHost as hostWithSuffixes,
  isSepzokOfficialUrl as urlWithSuffixes,
  officialNetworkAllowed,
  officialSettingsPageBlocked,
  settingsPageWithoutOfficialAccount,
} from './officialNetworkGate.ts'

const OFFICIAL_HOST_SUFFIXES: readonly string[] = []

export { officialNetworkAllowed, officialSettingsPageBlocked, settingsPageWithoutOfficialAccount }

export function isSepzokOfficialHost(hostname: string): boolean {
  return hostWithSuffixes(hostname, OFFICIAL_HOST_SUFFIXES)
}

export function isSepzokOfficialUrl(url: string): boolean {
  return urlWithSuffixes(url, OFFICIAL_HOST_SUFFIXES)
}

export function allowOfficialHostUrl(url: string, allowed = officialNetworkAllowed()): string {
  return allowWithSuffixes(url, OFFICIAL_HOST_SUFFIXES, allowed)
}

export function dropBlockedOfficialUrls(
  urls: readonly string[],
  allowed = officialNetworkAllowed(),
): string[] {
  return dropWithSuffixes(urls, OFFICIAL_HOST_SUFFIXES, allowed)
}
