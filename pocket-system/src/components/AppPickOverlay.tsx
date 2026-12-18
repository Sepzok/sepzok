import { useMemo, useState } from 'react'
import type { PocketApp } from '../types'
import { buildAppScreenCells } from '../lib/library/appScreenPager.ts'
import { loadLibraryAppLayout } from '../lib/library/appLayout.ts'
import { useT } from '../lib/i18n/react'
import { LibraryAppsScreenPager } from './LibraryAppsScreenPager'
import { AppIconBadge } from './AppIconBadge'
import { Button } from './Button'
import { AppsIconCell } from './LibraryAppsIconCell'
import { Modal } from './Modal'
import { PocketEmptyState } from './PocketEmptyState'

export type AppPickItem = {
  id: string
  name: string
  icon?: PocketApp['icon']
  subtitle?: string
  createdAt?: number
}

function AppPickListRow<T extends AppPickItem>({
  item,
  disabled,
  selected,
  multiple,
  onActivate,
}: {
  item: T
  disabled?: boolean
  selected: boolean
  multiple: boolean
  onActivate: (item: T) => void
}) {
  return (
    <article className={`host-row${selected ? ' is-selected' : ''}`}>
      <button
        type="button"
        className="host-row-main"
        disabled={disabled}
        aria-pressed={multiple ? selected : undefined}
        onClick={() => onActivate(item)}
      >
        <AppIconBadge
          icon={item.icon}
          name={item.name}
          size={48}
          className="host-row-icon"
          lazy
        />
        <div className="host-row-body">
          <div className="host-row-title-line">
            <span className="host-row-title">{item.name}</span>
          </div>
          {item.subtitle ? <p className="host-row-sub">{item.subtitle}</p> : null}
        </div>
        {multiple ? (
          <span
            className={`app-pick-check${selected ? ' is-on' : ''}`}
            aria-hidden
          >
            {selected ? '✓' : ''}
          </span>
        ) : null}
      </button>
    </article>
  )
}

export function AppPickOverlay<T extends AppPickItem>({
  title,
  apps,
  emptyTitle,
  emptyBody,
  emptyAction,
  emptySecondary,
  hint,
  busy,
  lockCancelWhileBusy,
  cancelLabel,
  confirmLabel,
  multiple = false,
  defaultSelectedIds,
  onPick,
  onCancel,
}: {
  title: string
  apps: T[]
  emptyTitle: string
  emptyBody?: string
  emptyAction?: { label: string; onClick: () => void }
  emptySecondary?: { label: string; onClick: () => void }
  hint?: string
  busy?: boolean
  lockCancelWhileBusy?: boolean
  cancelLabel?: string
  confirmLabel?: string
  multiple?: boolean
  defaultSelectedIds?: string[]
  onPick: (apps: T[]) => void
  onCancel: () => void
}) {
  const t = useT()
  const [selectedIds, setSelectedIds] = useState(
    () => new Set(defaultSelectedIds ?? []),
  )
  const layout = useMemo(() => loadLibraryAppLayout(), [])
  const cells = useMemo(
    () => buildAppScreenCells({ includeDraft: false, apps }),
    [apps],
  )
  const layoutKey = useMemo(() => apps.map((app) => app.id).join('|'), [apps])
  const selectedApps = useMemo(
    () => apps.filter((app) => selectedIds.has(app.id)),
    [apps, selectedIds],
  )
  const allSelected =
    apps.length > 0 && apps.every((app) => selectedIds.has(app.id))

  function activate(app: T) {
    if (!multiple) {
      onPick([app])
      return
    }
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(app.id)) next.delete(app.id)
      else next.add(app.id)
      return next
    })
  }

  function confirmMultiple() {
    if (selectedApps.length === 0) return
    onPick(selectedApps)
  }

  return (
    <Modal
      title={title}
      showCancel
      busy={busy}
      lockCancelWhileBusy={lockCancelWhileBusy}
      cancelLabel={cancelLabel}
      confirmLabel={multiple ? (confirmLabel ?? t('chrome.appPick.confirm')) : undefined}
      confirmDisabled={multiple && selectedApps.length === 0}
      onConfirm={multiple ? confirmMultiple : undefined}
      onCancel={onCancel}
      className={`app-pick-overlay${layout === 'list' ? ' is-list' : ' is-grid'}`}
      footerStart={
        multiple && apps.length > 0 ? (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setSelectedIds(
                allSelected ? new Set() : new Set(apps.map((app) => app.id)),
              )
            }}
          >
            {allSelected
              ? t('chrome.appPick.selectNone')
              : t('chrome.appPick.selectAll')}
          </Button>
        ) : null
      }
    >
      {hint ? <p className="field-hint">{hint}</p> : null}
      {apps.length === 0 ? (
        <PocketEmptyState
          title={emptyTitle}
          body={emptyBody}
          primary={emptyAction}
          secondary={emptySecondary}
        />
      ) : layout === 'list' ? (
        <div className="store-row-list app-pick-list">
          {apps.map((app) => (
            <AppPickListRow
              key={app.id}
              item={app}
              disabled={busy}
              selected={selectedIds.has(app.id)}
              multiple={multiple}
              onActivate={activate}
            />
          ))}
        </div>
      ) : (
        <div className="app-pick-apps-frame" data-apps-screen-frame="">
          <LibraryAppsScreenPager
            cells={cells}
            layoutKey={layoutKey}
            renderCell={(cell) => {
              if (cell.kind !== 'app') return null
              const app = cell.app
              return (
                <AppsIconCell
                  key={app.id}
                  name={app.name}
                  icon={app.icon}
                  selectMode={multiple}
                  selected={selectedIds.has(app.id)}
                  disabled={busy}
                  onSelect={() => activate(app)}
                  onEnterSelect={() => activate(app)}
                  onToggleSelect={() => activate(app)}
                />
              )
            }}
          />
        </div>
      )}
    </Modal>
  )
}
