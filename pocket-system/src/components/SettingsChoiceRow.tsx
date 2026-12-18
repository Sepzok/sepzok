import { useT } from '../lib/i18n/react'

export interface SettingsChoiceRowProps {
  title: string
  preview?: string
  selected?: boolean
  disabled?: boolean
  onClick: () => void
}

/** Single-choice row with checkmark — no navigation chevron. */
export function SettingsChoiceRow({
  title,
  preview,
  selected = false,
  disabled = false,
  onClick,
}: SettingsChoiceRowProps) {
  const t = useT()
  return (
    <button
      type="button"
      className={`settings-choice-row${selected ? ' is-selected' : ''}`}
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="settings-nav-main">
        <span className="settings-nav-text">
          <span className="settings-section-title">{title}</span>
          {preview ? (
            <span className="settings-section-preview settings-choice-preview">{preview}</span>
          ) : null}
        </span>
      </span>
      {selected ? (
        <span className="settings-nav-check" aria-label={t('chrome.common.inUse')}>
          ✓
        </span>
      ) : (
        <span className="settings-choice-spacer" aria-hidden="true" />
      )}
    </button>
  )
}
