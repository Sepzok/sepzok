import { useId } from 'react'
import { LOCALES, type Locale } from '../lib/i18n'
import { useLocale, useSetLocale, useT } from '../lib/i18n/react'

const LABELS: Record<Locale, 'chrome.language.zhCN' | 'chrome.language.en'> = {
  'zh-CN': 'chrome.language.zhCN',
  en: 'chrome.language.en',
}

/** Compact locale switcher for first-run screens (same persist path as Settings). */
export function LanguageSwitch() {
  const t = useT()
  const locale = useLocale()
  const setLocale = useSetLocale()
  const labelId = useId()

  return (
    <div className="language-switch" role="radiogroup" aria-labelledby={labelId}>
      <span className="language-switch-label" id={labelId}>
        {t('chrome.language.title')}
      </span>
      <div className="language-switch-options">
        {LOCALES.map((id) => {
          const selected = locale === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`language-switch-btn${selected ? ' is-selected' : ''}`}
              onClick={() => {
                if (!selected) setLocale(id)
              }}
            >
              {t(LABELS[id])}
            </button>
          )
        })}
      </div>
    </div>
  )
}
