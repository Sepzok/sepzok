import { useState } from 'react'
import { useT } from '../lib/i18n/react'
import { PageBackButton } from './PageBackButton'
import {
  applyCloudSetup,
  dismissCloudSetup,
  settingsPageForCloudSetup,
  type CloudSetupOption,
} from '../lib/intlSetup/cloudSetup.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'
import '../styles/intl-first-setup.css'

/** Official only — mine URL connect retired. */
const OPTIONS: readonly CloudSetupOption[] = ['official']

export function CloudSetupSheet({
  intent,
  onOpenSettings,
  onSkip,
  onDone,
}: {
  intent: 'create' | 'home'
  onOpenSettings: (page: SettingsPage) => void
  onSkip: () => void
  onDone: () => void
  onMessage?: (msg: string) => void
}) {
  const t = useT()
  const [phase, setPhase] = useState<'pick' | CloudSetupOption>('pick')
  const title =
    intent === 'home'
      ? t('chrome.intlSetup.cloudTitleHome')
      : t('chrome.intlSetup.cloudTitle')
  const skipLabel =
    intent === 'home'
      ? t('chrome.intlSetup.leaveHome')
      : t('chrome.intlSetup.skip')

  function skipSheet() {
    // Create: persist dismiss so the offer does not loop. Home: just leave.
    if (intent === 'create') dismissCloudSetup()
    onSkip()
  }

  const setupClass =
    intent === 'home'
      ? 'intl-first-setup intl-first-setup--embedded'
      : 'intl-first-setup'

  if (phase === 'pick') {
    return (
      <div
        className={setupClass}
        role="dialog"
        aria-labelledby="cloud-setup-title"
        data-testid="cloud-setup-sheet"
        data-intent={intent}
      >
        <div className="intl-first-setup-card">
          <h1 id="cloud-setup-title" className="intl-first-setup-title">
            {title}
          </h1>
          <div
            className="intl-first-setup-options"
            role="radiogroup"
            aria-label={title}
          >
            {OPTIONS.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={false}
                className="intl-first-setup-option"
                data-testid={`cloud-setup-option-${id}`}
                onClick={() => {
                  applyCloudSetup(id)
                  setPhase(id)
                }}
              >
                <span className="intl-first-setup-option-label">
                  {t(`chrome.intlSetup.cloud.${id}`)}
                </span>
                <span className="intl-first-setup-option-hint">
                  {t(`chrome.intlSetup.cloud.${id}Hint`)}
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="intl-first-setup-skip"
            data-testid="cloud-setup-skip"
            onClick={skipSheet}
          >
            {skipLabel}
          </button>
        </div>
      </div>
    )
  }

  const id = phase
  return (
    <div
      className={setupClass}
      role="dialog"
      aria-labelledby="cloud-setup-guide-title"
      data-testid="cloud-setup-guide"
      data-intent={intent}
    >
      <div className="intl-first-setup-card">
        <PageBackButton
          testId="cloud-setup-back"
          onClick={() => setPhase('pick')}
        />
        <h1 id="cloud-setup-guide-title" className="intl-first-setup-title">
          {t(`chrome.intlSetup.cloud.guide.${id}.title`)}
        </h1>
        <p className="intl-dev-guide-step">
          {t(`chrome.intlSetup.cloud.guide.${id}.body`)}
        </p>
        <button
          type="button"
          className="intl-dev-setup-open"
          data-testid="cloud-setup-open-settings"
          onClick={() => onOpenSettings(settingsPageForCloudSetup(id))}
        >
          {t(`chrome.intlSetup.cloud.open.${id}`)}
        </button>
        <button
          type="button"
          className="intl-first-setup-continue"
          data-testid="cloud-setup-done"
          onClick={() => {
            if (intent === 'create') {
              dismissCloudSetup()
              onDone()
            } else {
              setPhase('pick')
            }
          }}
        >
          {t('chrome.intlSetup.done')}
        </button>
        {intent === 'home' ? (
          <button
            type="button"
            className="intl-first-setup-skip"
            data-testid="cloud-setup-leave-home"
            onClick={skipSheet}
          >
            {skipLabel}
          </button>
        ) : null}
      </div>
    </div>
  )
}
