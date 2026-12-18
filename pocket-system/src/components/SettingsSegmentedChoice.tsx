import type { ReactNode } from 'react'

export type SettingsSegmentItem = {
  id: string
  label: string
}

/**
 * Two equal top segments + full-width body (settings / gate chrome).
 * Selected segment uses accent wash; not content-chip styling.
 */
export function SettingsSegmentedChoice({
  items,
  value,
  onChange,
  children,
}: {
  items: readonly SettingsSegmentItem[]
  value: string
  onChange: (id: string) => void
  children?: ReactNode
}) {
  return (
    <div className="settings-segmented-choice" data-testid="settings-segmented-choice">
      <div className="settings-segmented-choice-tabs" role="tablist">
        {items.map((item) => {
          const active = item.id === value
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={
                active
                  ? 'settings-segmented-choice-tab is-active'
                  : 'settings-segmented-choice-tab'
              }
              data-testid={`settings-segment-${item.id}`}
              onClick={() => onChange(item.id)}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      <div className="settings-segmented-choice-body" role="tabpanel">
        {children}
      </div>
    </div>
  )
}
