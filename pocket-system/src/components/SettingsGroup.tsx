import { Children, type ReactNode } from 'react'
import { SettingsHint } from './SettingsHint'

interface Props {
  title?: string
  /** Accessible name when the group draws no visible title (simple pages). */
  ariaLabel?: string
  hint?: ReactNode
  /** T2: one short line for the whole group, below the card. */
  footer?: ReactNode
  children?: ReactNode
}

function hasRenderableNode(node: ReactNode): boolean {
  return node != null && node !== false && node !== ''
}

/** Section band: optional title/hint + one grouped list surface (hairline rows). */
export function SettingsGroup({ title, ariaLabel, hint, footer, children }: Props) {
  const hasCard = Children.count(children) > 0
  const hasFooter = hasRenderableNode(footer)
  return (
    <section className="settings-group" aria-label={ariaLabel}>
      {title || hint ? (
        <div className="settings-group-head">
          {title ? <h2 className="settings-group-title">{title}</h2> : null}
          {hint ? <SettingsHint label={title || ''}>{hint}</SettingsHint> : null}
        </div>
      ) : null}
      {hasCard ? <div className="settings-group-card">{children}</div> : null}
      {hasFooter ? (
        typeof footer === 'string' ? (
          <p className="settings-group-footer">{footer}</p>
        ) : (
          <div className="settings-group-footer">{footer}</div>
        )
      ) : null}
    </section>
  )
}
