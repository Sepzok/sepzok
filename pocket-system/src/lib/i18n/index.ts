export type { Locale, MessageParams, MessageCatalog } from './types.ts'
export {
  LOCALES,
  DEFAULT_LOCALE,
  FALLBACK_LOCALE,
} from './types.ts'
export {
  LOCALE_STORAGE_KEY,
  isLocale,
  localeFromNavigator,
  loadOrSeedLocale,
  readStoredLocale,
  writeStoredLocale,
} from './storage.ts'
export { CATALOGS, catalogKeys } from './catalog.ts'
export {
  t,
  tZh,
  getLocale,
  setLocale,
  initLocale,
  ensureLocaleInitialized,
  setLocaleForTests,
  collatorLocale,
  applyDocumentLang,
  LOCALE_CHANGE_EVENT,
} from './runtime.ts'
export {
  hasNativeLocaleBridge,
  syncNativeLocale,
} from './nativeLocale.ts'
export { changeLocale } from './changeLocale.ts'
export { interpolate } from './interpolate.ts'
/** React hooks/provider: import from `../lib/i18n/react` (keeps Node tests free of .tsx). */
