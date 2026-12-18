import { observeOverlayLayout, overlayViewport } from '../lib/ui/observeHostLayout.ts'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  actionGroupIsPriority,
  actionGroupLabel,
  partitionActionItemsByGroup,
} from '../lib/actionMenuGroups.ts'
import { Button } from './Button'
import { pushOverlayBack } from '../lib/overlayBack.ts'

export interface ActionMenuItem {
  id: string
  label: string
  leading?: ReactNode
  onClick: () => void
  disabled?: boolean
  danger?: boolean
  selected?: boolean
  /** Consecutive items with the same key render as one visual group. */
  group?: string
  /** Visible heading for the group. Omitted groups stay unlabeled. */
  groupLabel?: string
  /** Lead group: shown first by callers and styled as the priority block. */
  priority?: boolean
  /** Action sheet only: drill into this named submenu instead of the first level. */
  submenu?: string
}

interface Props {
  label: ReactNode
  items: ActionMenuItem[]
  size?: 'sm' | 'md'
  variant?: 'primary' | 'ghost' | 'danger'
  align?: 'start' | 'end'
  disabled?: boolean
  ariaLabel?: string
  className?: string
  triggerClassName?: string
}

export function ActionMenu({
  label,
  items,
  size = 'sm',
  variant = 'ghost',
  align = 'end',
  disabled = false,
  ariaLabel,
  className = '',
  triggerClassName = '',
}: Props) {
  const [open, setOpen] = useState(false)
  const [placement, setPlacement] = useState<'down' | 'up'>('down')
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useLayoutEffect(() => {
    if (!open) return
    const root = rootRef.current
    const panel = root?.querySelector<HTMLElement>('.action-menu-panel')
    if (!root || !panel) return

    const place = () => {
      const trigger = root.getBoundingClientRect()
      const viewport = overlayViewport()
      const top = Math.max(trigger.bottom, viewport.top + 4)
      const bottom = Math.min(trigger.top, viewport.top + viewport.height - 4)
      const spaceBelow = viewport.top + viewport.height - top - 12
      const spaceAbove = bottom - viewport.top - 12
      const needed = Math.min(panel.scrollHeight, viewport.height * 0.5)
      const next =
        spaceBelow < needed && spaceAbove > spaceBelow ? 'up' : 'down'
      const room = next === 'up' ? spaceAbove : spaceBelow
      panel.style.maxHeight = `${Math.max(0, Math.min(room, viewport.height * 0.5))}px`
      panel.style.transform = `translateY(${next === 'up' ? bottom - trigger.top : top - trigger.bottom}px)`
      setPlacement(next)

      // Keep wide panels inside the viewport horizontally.
      panel.style.left = ''
      panel.style.right = ''
      if (align === 'end') {
        panel.style.right = '0'
      } else {
        panel.style.left = '0'
      }
      const rect = panel.getBoundingClientRect()
      if (rect.left < 8) {
        panel.style.left = `${8 - trigger.left}px`
        panel.style.right = 'auto'
      } else if (rect.right > window.innerWidth - 8) {
        panel.style.right = `${trigger.right - (window.innerWidth - 8)}px`
        panel.style.left = 'auto'
      }
    }
    place()
    return observeOverlayLayout(place)
  }, [open, items, align])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    const unback = pushOverlayBack(
      () => {
        setOpen(false)
        return true
      },
      'action-menu',
      { occludeNativePreview: false },
    )
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
      unback()
    }
  }, [open])

  return (
    <div
      className={`action-menu action-menu-${align}${className ? ` ${className}` : ''}`}
      ref={rootRef}
    >
      <Button
        size={size}
        variant={variant}
        disabled={disabled}
        className={triggerClassName}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </Button>
      {open ? (
        <div
          className={`action-menu-panel${placement === 'up' ? ' is-up' : ''}`}
          role="menu"
          id={menuId}
        >
          {partitionActionItemsByGroup(items).map((group) => {
            const lead = group[0]
            if (!lead) return null
            const priority = actionGroupIsPriority(group)
            const heading = actionGroupLabel(group)
            return (
              <div
                key={`${lead.group ?? 'default'}:${lead.id}`}
                className={`action-menu-group${priority ? ' is-priority' : ''}`}
                role="group"
                aria-label={heading}
              >
                {heading ? (
                  <p className="action-menu-group-label">{heading}</p>
                ) : null}
                {group.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className={`action-menu-item${item.danger ? ' is-danger' : ''}${priority ? ' is-priority' : ''}${item.selected ? ' is-selected' : ''}`}
                    disabled={item.disabled}
                    aria-checked={item.selected || undefined}
                    onClick={() => {
                      setOpen(false)
                      item.onClick()
                    }}
                  >
                    {item.leading ? (
                      <span className="action-menu-item-inner">
                        <span className="action-menu-item-leading">
                          {item.leading}
                        </span>
                        <span className="action-menu-item-label">{item.label}</span>
                      </span>
                    ) : (
                      item.label
                    )}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
