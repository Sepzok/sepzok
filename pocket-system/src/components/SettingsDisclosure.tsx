import { useState, type ReactNode } from 'react'

/**
 * Expand/collapse with one toggle pinned to the top of the block.
 * Opening adds content below the header; the control does not move.
 */
export function SettingsDisclosure({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <section className="settings-fold">
      <button
        type="button"
        className="settings-fold-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="settings-group-title">{title}</span>
        <span
          className={`settings-fold-chevron${open ? ' is-open' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open ? <div className="settings-fold-body">{children}</div> : null}
    </section>
  )
}
