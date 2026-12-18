import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
  className?: string
}

/** One settings-card row that may contain actions or extra lines. Divider is outside. */
export function SettingsGroupItem({ children, className = '' }: Props) {
  return (
    <div className={`settings-group-item${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  )
}
