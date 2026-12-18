import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
/** Dismissed fingerprint of official-copy updates the user already saw. */

export const OFFICIAL_COPY_UPDATE_HINT_KEY =
  'sepzok.library.officialCopyUpdateHintDismissed'

export function loadOfficialCopyUpdateHintDismissed(): string {
  try {
    return hostStorageGet(OFFICIAL_COPY_UPDATE_HINT_KEY) ?? ''
  } catch {
    return ''
  }
}

/** @returns false when storage write failed (quota / private mode). */
export function saveOfficialCopyUpdateHintDismissed(
  fingerprint: string,
): boolean {
  try {
    if (!fingerprint) {
      hostStorageRemove(OFFICIAL_COPY_UPDATE_HINT_KEY)
    } else {
      hostStorageSet(OFFICIAL_COPY_UPDATE_HINT_KEY, fingerprint)
    }
    return loadOfficialCopyUpdateHintDismissed() === fingerprint
  } catch {
    return false
  }
}

function fingerprintKeys(value: string): string[] {
  return value.split('|').filter(Boolean)
}

/** Union of dismissed catalog versions; hint returns only for unseen versions. */
export function mergeOfficialCopyUpdateHintDismissed(
  fingerprint: string,
  previous: string = loadOfficialCopyUpdateHintDismissed(),
): string {
  return [...new Set([...fingerprintKeys(previous), ...fingerprintKeys(fingerprint)])]
    .sort()
    .join('|')
}

export function shouldShowOfficialCopyUpdateHint(
  fingerprint: string,
  dismissed: string = loadOfficialCopyUpdateHintDismissed(),
): boolean {
  if (!fingerprint) return false
  const dismissedKeys = new Set(fingerprintKeys(dismissed))
  return fingerprintKeys(fingerprint).some((key) => !dismissedKeys.has(key))
}
