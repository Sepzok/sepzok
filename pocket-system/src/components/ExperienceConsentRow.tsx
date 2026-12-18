import { useId } from 'react'
import { useT } from '../lib/i18n/react'

export type ExperienceConsentRowProps = {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
}

/** Optional diagnostic consent. Does not gate login; the hint line explains it. */
export function ExperienceConsentRow({
  checked,
  onCheckedChange,
  disabled = false,
}: ExperienceConsentRowProps) {
  const t = useT()
  const inputId = useId()
  const label = t('settings.online.experience.consentLabel')

  return (
    <div
      className={`settings-check-row legal-consent-row experience-consent-row${
        disabled ? ' is-disabled' : ''
      }`}
      data-testid="experience-consent-optional"
      onClick={(event) => {
        if (disabled) return
        const target = event.target
        if (!(target instanceof Element)) return
        if (target.closest('button, a, input, label')) return
        onCheckedChange(!checked)
      }}
    >
      <input
        id={inputId}
        type="checkbox"
        className="legal-consent-checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onCheckedChange(event.target.checked)}
        data-testid="experience-consent-checkbox"
      />
      <span className="experience-consent-text">
        <span className="experience-consent-title-row">
          <label htmlFor={inputId} className="experience-consent-title">
            {label}
          </label>
        </span>
        <span className="settings-toggle-hint experience-consent-hint">
          {t('settings.online.experience.hint')}
        </span>
      </span>
    </div>
  )
}
