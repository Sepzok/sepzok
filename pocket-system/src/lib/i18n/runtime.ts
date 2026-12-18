import { CATALOGS } from './catalog.ts'
import { pluginMessage } from './pluginCatalog.ts'
import { interpolate } from './interpolate.ts'
import {
  liveIntlLocaleHold,
  liveIntlLocaleHoldInput,
  shouldReleaseIntlLocaleHold,
} from '../intlSetup/gate.ts'
import {
  loadOrSeedLocale,
  resolveBootLocale,
  writeLocaleChosen,
  writeStoredLocale,
} from './storage.ts'
import {
  DEFAULT_LOCALE,
  FALLBACK_LOCALE,
  type Locale,
  type MessageParams,
} from './types.ts'

export const LOCALE_CHANGE_EVENT = 'pocket-locale-change'

let currentLocale: Locale = DEFAULT_LOCALE
let initialized = false

/** DEV e2e query locks the locale for the whole page, even if a backup writes another. */
function e2eLockedLocale(): Locale | null {
  if (typeof document === 'undefined') return null
  const locked = document.documentElement?.dataset?.pocketE2eLocale
  if (locked === 'en' || locked === 'zh-CN') return locked
  return null
}

export function getLocale(): Locale {
  return e2eLockedLocale() ?? currentLocale
}

export function applyDocumentLang(locale: Locale): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale
}

function emitLocaleChange(locale: Locale): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(LOCALE_CHANGE_EVENT, { detail: { locale } }),
  )
}

/** Boot: load/seed locale and sync document lang. Call once before render. */
export function initLocale(navigatorLanguage?: string | null): Locale {
  currentLocale = resolveBootLocale(navigatorLanguage, liveIntlLocaleHold())
  initialized = true
  applyDocumentLang(currentLocale)
  return currentLocale
}

/**
 * In-memory locale while the language step is open. Does not write storage.
 */
export function previewLocale(locale: Locale): void {
  ensureLocaleInitialized()
  if (currentLocale === locale) return
  currentLocale = locale
  applyDocumentLang(locale)
  emitLocaleChange(locale)
}

/** Persist the confirmed language. Intl setup sets the chosen mark first. */
export function confirmLocaleChoice(locale: Locale): void {
  writeLocaleChosen()
  setLocale(locale)
}

/**
 * After native distribution arrives: preview / lite / player intl seed as usual.
 * Full intl stays on the unconfirmed English hold.
 */
export function syncIntlLocaleHold(navigatorLanguage?: string | null): void {
  if (!shouldReleaseIntlLocaleHold(liveIntlLocaleHoldInput())) return
  setLocale(loadOrSeedLocale(navigatorLanguage))
}

export function ensureLocaleInitialized(): Locale {
  if (!initialized) return initLocale()
  return currentLocale
}

/**
 * Persist + apply locale. Callers should also sync Android native locale when
 * available (see nativeLocale.ts). Storage failure does not block in-memory switch.
 */
export function setLocale(locale: Locale): void {
  ensureLocaleInitialized()
  try {
    writeStoredLocale(locale)
  } catch (err) {
    if (typeof console !== 'undefined') {
      console.error('[i18n] failed to persist locale', err)
    }
  }
  currentLocale = locale
  applyDocumentLang(locale)
  emitLocaleChange(locale)
}

/** Test helper — does not persist. */
export function setLocaleForTests(locale: Locale): void {
  currentLocale = locale
  initialized = true
}

export function t(key: string, params?: MessageParams): string {
  ensureLocaleInitialized()
  const locale = getLocale()
  const primary = CATALOGS[locale][key] ?? pluginMessage(locale, key)
  if (primary !== undefined) {
    return interpolate(primary, params)
  }
  if (locale !== FALLBACK_LOCALE) {
    const fallback = CATALOGS[FALLBACK_LOCALE][key] ?? pluginMessage(FALLBACK_LOCALE, key)
    if (fallback !== undefined) {
      if (typeof console !== 'undefined') {
        console.error(`[i18n] missing key in ${locale}: ${key}`)
      }
      return interpolate(fallback, params)
    }
  }
  if (typeof console !== 'undefined') {
    console.error(`[i18n] missing key: ${key}`)
  }
  return key
}

/**
 * Always resolve from zh-CN catalog. Use for LLM-bound strings so UI locale
 * never bleeds into agent prompts / tool results / tool schemas.
 */
export function tZh(key: string, params?: MessageParams): string {
  const primary = CATALOGS['zh-CN'][key] ?? pluginMessage('zh-CN', key)
  if (primary !== undefined) {
    return interpolate(primary, params)
  }
  if (typeof console !== 'undefined') {
    console.error(`[i18n] missing zh-CN key: ${key}`)
  }
  return key
}

export function collatorLocale(): string {
  return getLocale()
}
