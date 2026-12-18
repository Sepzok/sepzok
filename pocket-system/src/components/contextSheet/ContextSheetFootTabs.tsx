import type { ReactNode } from 'react'

export type ContextSheetFootTabItem = {
  id: string
  label: string
  icon?: ReactNode
  disabled?: boolean
}

/**
 * Foot tab row for ContextSheet peers — icon + short label, same chrome as create sheet foot keys.
 */
export function ContextSheetFootTabs({
  items,
  value,
  onChange,
  testId = 'context-sheet-foot-tabs',
  ariaLabel,
}: {
  items: readonly ContextSheetFootTabItem[]
  value: string
  onChange: (id: string) => void
  testId?: string
  ariaLabel: string
}) {
  if (items.length === 0) return null
  return (
    <div
      className="context-sheet-foot-tabs"
      role="tablist"
      aria-label={ariaLabel}
      data-testid={testId}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={item.disabled === true}
            className={
              active
                ? 'context-sheet-foot-tab is-active'
                : 'context-sheet-foot-tab'
            }
            data-testid={`${testId}-${item.id}`}
            onClick={() => {
              if (item.disabled) return
              onChange(item.id)
            }}
          >
            {item.icon ? (
              <span className="context-sheet-foot-tab-icon" aria-hidden>
                {item.icon}
              </span>
            ) : null}
            <span className="context-sheet-foot-tab-label">{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}