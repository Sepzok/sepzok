import { syncNativeLocale } from './nativeLocale.ts'
import { setLocale } from './runtime.ts'
import type { Locale } from './types.ts'

/** Persist SPA locale and best-effort sync Android application locales. */
export function changeLocale(locale: Locale): void {
  setLocale(locale)
  try {
    syncNativeLocale(locale)
  } catch (err) {
    if (typeof console !== 'undefined') {
      console.error('[i18n] native locale sync failed', err)
    }
  }
}
