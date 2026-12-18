import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { changeLocale } from './changeLocale.ts'
import {
  getLocale,
  LOCALE_CHANGE_EVENT,
  t as tRuntime,
} from './runtime.ts'
import type { Locale, MessageParams } from './types.ts'

type I18nContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: string, params?: MessageParams) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => getLocale())

  useEffect(() => {
    const onChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ locale: Locale }>).detail
      if (detail?.locale) setLocaleState(detail.locale)
      else setLocaleState(getLocale())
    }
    window.addEventListener(LOCALE_CHANGE_EVENT, onChange)
    return () => window.removeEventListener(LOCALE_CHANGE_EVENT, onChange)
  }, [])

  const value: I18nContextValue = {
    locale,
    setLocale: (next) => {
      changeLocale(next)
      setLocaleState(next)
    },
    t: tRuntime,
  }

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useLocale(): Locale {
  const ctx = useContext(I18nContext)
  if (!ctx) return getLocale()
  return ctx.locale
}

export function useSetLocale(): (locale: Locale) => void {
  const ctx = useContext(I18nContext)
  if (!ctx) {
    return (locale: Locale) => changeLocale(locale)
  }
  return ctx.setLocale
}

export function useT(): (key: string, params?: MessageParams) => string {
  const ctx = useContext(I18nContext)
  // Re-subscribe via locale so consumers re-render on change
  useLocale()
  return ctx?.t ?? tRuntime
}
