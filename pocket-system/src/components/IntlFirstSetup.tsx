import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  readLegalPromptVisible,
  subscribeLegalPromptVisible,
} from '../lib/legal/legalPromptVisibility.ts'
import { changeLocale } from '../lib/i18n/changeLocale.ts'
import { useT } from '../lib/i18n/react'
import { confirmLocaleChoice, previewLocale, syncIntlLocaleHold } from '../lib/i18n/runtime.ts'
import { readLocaleChosen } from '../lib/i18n/storage.ts'
import type { Locale } from '../lib/i18n/types.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'
import {
  markChannelGuideSeen,
  readLiveChannelGuide,
} from '../lib/firstRun/channelGuide.ts'
import { closeHostCapabilitySheet } from '../lib/ondevice/capabilitySheet.ts'
import {
  isIntlFullAndroidShell,
  readInjectedDistribution,
  subscribeInjectedDistribution,
} from '../lib/intlSetup/watch.ts'
import '../styles/intl-first-setup.css'

export function IntlFirstSetup({
  onOpenSettings: _onOpenSettings,
  onOpenAccount,
  onOpenByok,
}: {
  /** Kept for App wiring; AI setup moved to create. */
  onOpenSettings: (page: SettingsPage) => void
  /** After language, open sign-in (or BYOK) without a second modal. */
  onOpenAccount: () => void
  onOpenByok: () => void
}) {
  const distribution = useSyncExternalStore(
    subscribeInjectedDistribution,
    readInjectedDistribution,
    () => null,
  )
  const legalUp = useSyncExternalStore(
    subscribeLegalPromptVisible,
    readLegalPromptVisible,
    () => false,
  )
  const [localePick, setLocalePick] = useState<Locale>('en')
  const [chosenTick, setChosenTick] = useState(0)

  useEffect(() => {
    syncIntlLocaleHold()
  }, [distribution])

  const localeChosen = readLocaleChosen()
  void chosenTick
  void _onOpenSettings

  if (!isIntlFullAndroidShell()) return null
  if (localeChosen) return null
  if (legalUp) return null
  return (
    <LanguageStep
      picked={localePick}
      onPick={(locale) => {
        setLocalePick(locale)
        previewLocale(locale)
      }}
      onContinue={() => {
        confirmLocaleChoice(localePick)
        changeLocale(localePick)
        // Resolve before marking seen — marking first would hide the kind.
        const next = readLiveChannelGuide({ intlSetupPending: false })
        markChannelGuideSeen('acted')
        // Language already covered first-run; do not leave a sheet under it.
        closeHostCapabilitySheet()
        if (next === 'login') onOpenAccount()
        else if (next === 'byok') onOpenByok()
        setChosenTick((n) => n + 1)
      }}
    />
  )
}

function LanguageStep({
  picked,
  onPick,
  onContinue,
}: {
  picked: Locale
  onPick: (locale: Locale) => void
  onContinue: () => void
}) {
  const t = useT()
  return (
    <div className="intl-first-setup" role="dialog" aria-labelledby="intl-setup-language-title">
      <div className="intl-first-setup-card">
        <h1 id="intl-setup-language-title" className="intl-first-setup-title">
          {t('chrome.intlSetup.languageTitle')}
        </h1>
        <div className="intl-first-setup-options" role="radiogroup" aria-label={t('chrome.intlSetup.languageTitle')}>
          <LocaleOption
            locale="en"
            label="English"
            selected={picked === 'en'}
            onPick={onPick}
          />
          <LocaleOption
            locale="zh-CN"
            label="中文"
            selected={picked === 'zh-CN'}
            onPick={onPick}
          />
        </div>
        <button type="button" className="intl-first-setup-continue" onClick={onContinue}>
          {t('chrome.intlSetup.languageContinue')}
        </button>
      </div>
    </div>
  )
}

function LocaleOption({
  locale,
  label,
  selected,
  onPick,
}: {
  locale: Locale
  label: string
  selected: boolean
  onPick: (locale: Locale) => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={
        selected
          ? 'intl-first-setup-option is-selected'
          : 'intl-first-setup-option'
      }
      onClick={() => onPick(locale)}
    >
      {label}
    </button>
  )
}
