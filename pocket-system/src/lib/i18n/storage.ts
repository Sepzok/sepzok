import { channelConfig } from '../capability/query.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import {
  LOCALES,
  type Locale,
} from './types.ts'

export const LOCALE_STORAGE_KEY = 'sepzok.locale.v1'
/** Set only after the person confirms a language. Absent means not chosen. */
export const LOCALE_CHOSEN_KEY = 'sepzok.locale.chosen.v1'

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/**
 * Map navigator.language → supported locale (seed only).
 * Chinese and English phones get their own language. Any other phone language
 * gets the edition default: Chinese for domestic, English for overseas and open source.
 */
export function localeFromNavigator(
  language: string | undefined | null,
  fallback: Locale = channelConfig().localeFallback,
): Locale {
  const raw = (language || '').trim().toLowerCase()
  if (raw === 'en' || raw.startsWith('en-')) return 'en'
  if (raw === 'zh' || raw.startsWith('zh-')) return 'zh-CN'
  return fallback
}

export function readStoredLocale(): Locale | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = hostStorageGet(LOCALE_STORAGE_KEY)
    if (isLocale(raw)) return raw
    return null
  } catch {
    return null
  }
}

export function writeStoredLocale(locale: Locale): void {
  if (typeof localStorage === 'undefined') {
    throw new Error('localStorage unavailable; cannot save locale')
  }
  hostStorageSet(LOCALE_STORAGE_KEY, locale)
}

export function readLocaleChosen(): boolean {
  try {
    return hostStorageGet(LOCALE_CHOSEN_KEY) === '1'
  } catch {
    return false
  }
}

export function writeLocaleChosen(): void {
  if (typeof localStorage === 'undefined') {
    throw new Error('localStorage unavailable; cannot save locale choice')
  }
  hostStorageSet(LOCALE_CHOSEN_KEY, '1')
}

/**
 * Intl full Android holds English until the person confirms.
 * That path must not call this with a navigator seed first.
 */
export function resolveBootLocale(
  navigatorLanguage: string | null | undefined,
  holdEnglish: boolean,
): Locale {
  if (holdEnglish && !readLocaleChosen()) return 'en'
  return loadOrSeedLocale(navigatorLanguage)
}

/**
 * Load persisted locale, or seed once from navigator and persist.
 * Never re-seeds on later loads when a value is already stored.
 */
export function loadOrSeedLocale(
  navigatorLanguage?: string | null,
): Locale {
  const stored = readStoredLocale()
  if (stored) return stored
  const seeded = localeFromNavigator(
    navigatorLanguage ??
      (typeof navigator !== 'undefined' ? navigator.language : null),
  )
  try {
    writeStoredLocale(seeded)
  } catch {
    // Seed without persist when storage blocked (private mode etc.)
  }
  return seeded
}
