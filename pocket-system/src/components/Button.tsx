import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useT } from '../lib/i18n/react'

type Variant = 'primary' | 'ghost' | 'danger' | 'default'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'md' | 'sm'
  loading?: boolean
  loadingLabel?: string
  children: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  {
    variant = 'default',
    size = 'md',
    loading = false,
    loadingLabel,
    disabled,
    className = '',
    children,
    ...rest
  },
  ref,
) {
  const t = useT()
  const classes = [
    'btn',
    variant === 'primary' ? 'btn-primary' : '',
    variant === 'ghost' ? 'btn-ghost' : '',
    variant === 'danger' ? 'btn-danger' : '',
    size === 'sm' ? 'btn-sm' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      ref={ref}
      type="button"
      className={classes}
      disabled={disabled || loading}
      data-state={loading ? 'loading' : undefined}
      {...rest}
      aria-busy={loading ? true : undefined}
    >
      {loading ? (loadingLabel ?? t('chrome.common.processing')) : children}
    </button>
  )
})
