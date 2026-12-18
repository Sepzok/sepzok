import { useT } from '../lib/i18n/react'

export function PageBackButton({
  onClick,
  className = '',
  ariaLabel,
  label,
  testId,
}: {
  onClick: () => void
  className?: string
  ariaLabel?: string
  /** Visible text; defaults to the shared back label. */
  label?: string
  /** Rendered as data-testid for e2e handles. */
  testId?: string
}) {
  const t = useT()
  const text = label || t('chrome.common.back')
  return (
    <button
      type="button"
      className={['page-back', className].filter(Boolean).join(' ')}
      onClick={onClick}
      aria-label={ariaLabel || text}
      data-testid={testId}
    >
      <svg
        className="page-back-icon"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        aria-hidden="true"
      >
        <path
          d="M14.5 5.5 8 12l6.5 6.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="page-back-label">{text}</span>
    </button>
  )
}
