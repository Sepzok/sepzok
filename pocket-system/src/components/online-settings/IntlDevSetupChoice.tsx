import { useState, useSyncExternalStore } from 'react'
import { useT } from '../../lib/i18n/react'
import {
  applyIntlDevSetup,
  intlDevSetupOptions,
  readIntlDevSetup,
  settingsPageForIntlDevSetup,
} from '../../lib/intlSetup/devSetup.ts'
import {
  isIntlFullAndroidShell,
  readInjectedDistribution,
  subscribeInjectedDistribution,
} from '../../lib/intlSetup/watch.ts'
import type { SettingsPage } from '../../lib/settingsNav.ts'
import '../../styles/intl-first-setup.css'

export function IntlDevSetupChoice({
  onNavigate,
  reserved = false,
}: {
  onNavigate: (page: SettingsPage) => void
  /** Same block, not tappable, until the native distribution label arrives. */
  reserved?: boolean
}) {
  const t = useT()
  const [revision, setRevision] = useState(0)
  const distribution = useSyncExternalStore(
    subscribeInjectedDistribution,
    readInjectedDistribution,
    () => null,
  )
  void distribution
  void revision
  const interactive = !reserved && isIntlFullAndroidShell()
  if (!interactive && !reserved) return null
  const current = readIntlDevSetup()
  // Settings model door order: phone (own key, only where ai.byok ships), computer, official.
  const options = intlDevSetupOptions()

  return (
    <div className="intl-dev-setup" aria-busy={reserved ? true : undefined}>
      <p className="intl-dev-setup-title">{t('chrome.intlSetup.devTitle')}</p>
      <div className="intl-first-setup-options" role="radiogroup" aria-label={t('chrome.intlSetup.devTitle')}>
        {options.map((id) => {
          const selected = current === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!interactive}
              className={
                selected
                  ? 'intl-first-setup-option is-selected'
                  : 'intl-first-setup-option'
              }
              onClick={() => {
                if (!interactive) return
                applyIntlDevSetup(id)
                setRevision((n) => n + 1)
              }}
            >
              <span className="intl-first-setup-option-label">
                {t(`chrome.intlSetup.dev.${id}`)}
              </span>
              <span className="intl-first-setup-option-hint">
                {t(`chrome.intlSetup.dev.${id}Hint`)}
              </span>
            </button>
          )
        })}
      </div>
      {current ? (
        <button
          type="button"
          className="intl-dev-setup-open"
          disabled={!interactive}
          onClick={() => {
            if (!interactive) return
            onNavigate(settingsPageForIntlDevSetup(current))
          }}
        >
          {t(`chrome.intlSetup.open.${current}`)}
        </button>
      ) : null}
    </div>
  )
}
