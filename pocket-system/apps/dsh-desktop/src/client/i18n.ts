import { useSyncExternalStore } from 'react'
import {
  DESKTOP_LOCALE_NS,
  en,
  zh,
  type DesktopLocaleKey,
} from './locales.ts'

type TranslateParams = Record<string, string | number | undefined>
type Translate = (key: string, params?: TranslateParams) => string

type LocaleFace = {
  register: (
    ns: string,
    dicts: { zh: Record<string, string>; en: Record<string, string> },
  ) => () => void
  bind: (ns: string) => Translate
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => { revision: number; active?: string }
}

function fallbackTranslate(key: string, params?: TranslateParams): string {
  const template = (zh as Record<string, string>)[key] ?? key
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name]
    return value == null ? `{${name}}` : String(value)
  })
}

let localeFace: LocaleFace | null = null
let boundT: Translate = fallbackTranslate

export { DESKTOP_LOCALE_NS }

/** Register dictionaries and bind the active translate for this plugin. */
export function installDesktopLocale(locale: LocaleFace) {
  localeFace = locale
  const dispose = locale.register(DESKTOP_LOCALE_NS, {
    zh: { ...zh },
    en: { ...en },
  })
  boundT = locale.bind(DESKTOP_LOCALE_NS)
  return dispose
}

/** Module-level translate (call after install). Safe before install: zh fallback. */
export function t(
  key: DesktopLocaleKey | string,
  params?: TranslateParams,
): string {
  return boundT(key, params)
}

/** Re-render when the host locale changes. */
export function useT(): Translate {
  useSyncExternalStore(
    (listener) => (localeFace ? localeFace.subscribe(listener) : () => {}),
    () => localeFace?.getSnapshot().revision ?? 0,
    () => 0,
  )
  return t
}

/** Active BCP 47 tag for collation (defaults to zh). */
export function activeCollatorLocale(): string {
  const active = localeFace?.getSnapshot().active
  if (!active) return 'zh'
  return String(active).toLowerCase().startsWith('en') ? 'en' : 'zh'
}

/** Subscribe to host locale revision (for re-registering view titles). */
export function subscribeLocale(listener: () => void): () => void {
  return localeFace ? localeFace.subscribe(listener) : () => {}
}
