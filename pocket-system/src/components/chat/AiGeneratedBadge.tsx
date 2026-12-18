import { useT } from '../../lib/i18n/react'

/** Explicit AIGC mark next to generated content (locale-aware short label). */
export function AiGeneratedBadge({
  className,
  variant = 'pill',
}: {
  className?: string
  variant?: 'pill' | 'subtle'
}) {
  const tr = useT()
  const label = tr('studio.aigc.badgeShort')
  const classes = [
    'ai-generated-badge',
    variant === 'subtle' ? 'ai-generated-badge--subtle' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <span className={classes} aria-label={label} data-testid="aigc-badge">
      {variant === 'subtle' ? (
        <svg
          className="ai-generated-badge-sparkle"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 2l2.2 6.3L21 10l-6.8 1.7L12 18l-2.2-6.3L3 10l6.8-1.7z" />
        </svg>
      ) : null}
      {label}
    </span>
  )
}
