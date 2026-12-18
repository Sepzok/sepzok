import type { ReactNode } from 'react'
import { useT } from '../lib/i18n/react'

interface Props {
  title: string
  preview?: ReactNode
  /** Right-side value text (native Settings detail). */
  detail?: string
  /** When true, show a checkmark for the active choice (e.g. AI transport). */
  active?: boolean
  disabled?: boolean
  onClick: () => void
  leading?: ReactNode
  /** Inline node immediately after the title (e.g. language icon). */
  titleTrailing?: ReactNode
  /** Optional trailing control instead of the default chevron. */
  trailing?: ReactNode
  className?: string
  testId?: string
}

export function SettingsNavRow({
  title,
  preview,
  detail,
  active = false,
  disabled = false,
  onClick,
  leading,
  titleTrailing,
  trailing,
  className,
  testId,
}: Props) {
  const t = useT()
  return (
    <button
      type="button"
      className={`settings-nav-row${active ? ' is-active' : ''}${leading ? ' has-leading' : ''}${className ? ` ${className}` : ''}`}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
    >
      <div className="settings-section-head">
        <span className="settings-nav-main">
          {leading ? (
            <span className="settings-nav-leading">{leading}</span>
          ) : null}
          <span className="settings-nav-text">
            <span className="settings-nav-title-row">
              <span className="settings-section-title">{title}</span>
              {titleTrailing}
            </span>
            {preview ? (
              <span className="settings-section-preview settings-nav-preview">
                {preview}
              </span>
            ) : null}
          </span>
        </span>
        <span className="settings-nav-trailing">
          {active ? (
            <span
              className="settings-nav-check"
              aria-label={t('chrome.common.inUse')}
            >
              ✓
            </span>
          ) : null}
          {detail ? (
            <span className="settings-nav-detail">{detail}</span>
          ) : null}
          {trailing ?? (
            <span
              className="settings-section-chevron settings-nav-chevron"
              aria-hidden="true"
            />
          )}
        </span>
      </div>
    </button>
  )
}
