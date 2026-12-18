import type { ReactNode } from 'react'

interface Props {
  title: ReactNode
  preview?: ReactNode
  disabled?: boolean
  busy?: boolean
  busyLabel?: ReactNode
  danger?: boolean
  /** Highlight as the current choice (e.g. open-tier picker). */
  selected?: boolean
  /** Stable handle for e2e / op-surface (data-testid). */
  testId?: string
  onClick: () => void
}

/** Full-width settings row that performs an action (no chevron). */
export function SettingsActionRow({
  title,
  preview,
  disabled = false,
  busy = false,
  busyLabel,
  danger = false,
  selected = false,
  testId,
  onClick,
}: Props) {
  const blocked = disabled || busy
  const detail = busy ? busyLabel ?? preview : preview
  return (
    <button
      type="button"
      className={`settings-action-row${danger ? ' is-danger' : ''}${
        busy ? ' is-busy' : ''
      }${selected ? ' is-selected' : ''}`}
      disabled={blocked}
      aria-pressed={selected || undefined}
      data-testid={testId}
      onClick={onClick}
    >
      <span className="settings-nav-text">
        <span className="settings-section-title">{title}</span>
        {detail ? (
          <span className="settings-section-preview settings-nav-preview">
            {detail}
          </span>
        ) : null}
      </span>
    </button>
  )
}
