import type { ReactNode } from 'react'

interface Props {
  title: ReactNode
  hint?: ReactNode
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
  className?: string
  /** Stable handle for e2e (data-testid on the row). */
  testId?: string
}

/**
 * Settings boolean row: title/hint leading, Switch trailing (Android/iOS Settings).
 * Keep LegalConsentRow / multi-select lists on left checkbox.
 */
export function SettingsToggleRow({
  title,
  hint,
  checked,
  disabled = false,
  onChange,
  className = '',
  testId,
}: Props) {
  return (
    <label
      data-testid={testId}
      className={`settings-toggle-row${disabled ? ' is-disabled' : ''}${
        className ? ` ${className}` : ''
      }`}
    >
      <span className="settings-toggle-text">
        <span className="settings-toggle-title">{title}</span>
        {hint ? <span className="settings-toggle-hint">{hint}</span> : null}
      </span>
      <span className="settings-switch">
        <input
          type="checkbox"
          role="switch"
          className="settings-switch-input"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="settings-switch-track" aria-hidden="true" />
      </span>
    </label>
  )
}
