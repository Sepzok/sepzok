import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { HomeDeviceRow } from '../../../../src/lib/home/homeDeviceRow.ts'
import { DeviceRosterRow } from '../../../../src/components/DeviceRosterRow'
import {
  clampMenuPanelInShell,
  resolveHomeDeviceMenuShell,
} from '../../../../src/lib/home/clampMenuPanel.ts'
import { requestLinkedConnectOther, requestLinkedDiscoverSelf } from '../../../../src/lib/linkedBridge.ts'
import { homeTierPresent, subscribeHomeDeviceTiers } from '../../../../src/lib/homeDeviceTier.ts'
import { pulseHostUi } from '../../../../src/lib/hostUiLane.ts'
import { useT } from '../../../../src/lib/i18n/react'
import {
  fulfillFirstMaterialTodo,
  readMaterialTodoSnapshot,
  subscribeMaterialTodos,
} from '../../../../src/lib/meshBridge.ts'
import { LAUNCHER_DOCK_DEVICES_SLOT, launcherDockSlotLabel } from '../../../../src/lib/launcher/dockSlots.ts'
import { renameMineDevice } from '../../../../src/lib/mineBridge.ts'
import { AppIconBadge } from '../../../../src/components/AppIconBadge'
import { DeviceRemoveConfirm } from '../../../../src/components/DeviceRemoveConfirm'
import { DeviceRenameModal } from '../../../../src/components/DeviceRenameModal'
import { DevicesIcon, PlusIcon } from '../../../../src/components/icons'

interface Props {
  rows: HomeDeviceRow[]
  currentId: HomeDeviceRow['id'] | string
  onSelect: (row: HomeDeviceRow) => void
  /** Remove a non-local device from the menu list. */
  onRemove?: (row: HomeDeviceRow) => void
  /** Pending proposal count for inbox entry (0 hides). */
  pendingProposalCount?: number
  onOpenProposalInbox?: () => void
  /** Dock sixth seat (glass icon + label) vs legacy toolbar icon. */
  placement?: 'dock' | 'toolbar'
}

type DeviceGroup = {
  kind: 'mine' | 'other'
  labelKey: string
  rows: HomeDeviceRow[]
}

function groupDeviceRows(rows: HomeDeviceRow[]): DeviceGroup[] {
  const mine: HomeDeviceRow[] = []
  const other: HomeDeviceRow[] = []
  for (const row of rows) {
    if (row.kind === 'local' || row.kind === 'mine') mine.push(row)
    else other.push(row)
  }
  const groups: DeviceGroup[] = []
  if (mine.length) {
    groups.push({
      kind: 'mine',
      labelKey: 'chrome.home.deviceKindMine',
      rows: mine,
    })
  }
  if (other.length) {
    groups.push({
      kind: 'other',
      labelKey: 'chrome.home.deviceKindOther',
      rows: other,
    })
  }
  return groups
}

function removeTestId(row: HomeDeviceRow): string {
  return `home-device-remove-${row.id}`
}

export function HomeDeviceMenu({
  rows,
  currentId,
  onSelect,
  onRemove,
  pendingProposalCount = 0,
  onOpenProposalInbox,
  placement = 'dock',
}: Props) {
  const t = useT()
  const materialTodos = useSyncExternalStore(
    subscribeMaterialTodos,
    readMaterialTodoSnapshot,
    readMaterialTodoSnapshot,
  )
  const linkedTierOn = useSyncExternalStore(
    subscribeHomeDeviceTiers,
    () => homeTierPresent('linked'),
    () => false,
  )
  const [open, setOpen] = useState(false)
  const [managing, setManaging] = useState(false)
  // Confirm / rename dialogs portal to body; keep their state outside the
  // panel so the outside-pointerdown close does not unmount them.
  const [pendingRemove, setPendingRemove] = useState<HomeDeviceRow | null>(null)
  const [renameRow, setRenameRow] = useState<HomeDeviceRow | null>(null)
  const [recordFailOrigin, setRecordFailOrigin] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const current = rows.find((r) => r.id === currentId) ?? rows[0]
  const groups = useMemo(() => groupDeviceRows(rows), [rows])
  const canManage = Boolean(onRemove) && rows.some((r) => r.kind !== 'local')
  const dockSlot = LAUNCHER_DOCK_DEVICES_SLOT
  const dockLabel = launcherDockSlotLabel(dockSlot)
  const menuLabel = t('chrome.home.deviceMenu')

  useEffect(() => {
    if (!canManage && managing) setManaging(false)
  }, [canManage, managing])

  useLayoutEffect(() => {
    if (!open) return
    const root = rootRef.current
    const panel = panelRef.current
    if (!root || !panel) return
    const place = () => {
      clampMenuPanelInShell({
        root,
        panel,
        shell: resolveHomeDeviceMenuShell(root),
      })
    }
    place()
    const onResize = () => place()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [open, groups, pendingProposalCount, managing, placement])

  useEffect(() => {
    if (!open) {
      setManaging(false)
      return
    }
    const onDoc = (e: MouseEvent | PointerEvent) => {
      const el = rootRef.current
      if (!el) return
      if (e.target instanceof Node && el.contains(e.target)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = () => {
    pulseHostUi('home_device_menu')
    setOpen((v) => !v)
  }

  return (
    <div
      className={`home-device-menu${open ? ' is-open' : ''}${managing ? ' is-managing' : ''}${
        placement === 'dock'
          ? ' home-device-menu--dock'
          : ' home-device-menu--toolbar'
      }`}
      ref={rootRef}
      data-testid="home-device-menu"
    >
      {placement === 'dock' ? (
        <button
          type="button"
          className="launcher-dock-slot home-device-menu-trigger"
          data-testid="home-device-menu-trigger"
          data-guide-target={dockSlot.guideTarget}
          data-shell-tab={dockSlot.shellTab}
          aria-label={menuLabel}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={listId}
          onClick={toggle}
        >
          <span className="launcher-dock-icon-wrap">
            <AppIconBadge
              icon={dockSlot.icon}
              name={dockLabel}
              size={36}
              label={dockLabel}
              glass
              forceGlass
            />
            {pendingProposalCount > 0 ? (
              <span
                className="home-device-menu-badge"
                data-testid="home-device-menu-proposal-badge"
              >
                {pendingProposalCount > 9 ? '9+' : pendingProposalCount}
              </span>
            ) : null}
          </span>
          <span className="launcher-dock-label">{dockLabel}</span>
        </button>
      ) : (
        <button
          type="button"
          className="host-home-info-device-btn home-device-menu-trigger"
          data-testid="home-device-menu-trigger"
          aria-label={current?.name?.trim() || menuLabel}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={listId}
          onClick={toggle}
        >
          <DevicesIcon size={18} />
          <span className="host-home-info-device-name">
            {current?.name?.trim() || menuLabel}
          </span>
          {pendingProposalCount > 0 ? (
            <span
              className="home-device-menu-badge"
              data-testid="home-device-menu-proposal-badge"
            >
              {pendingProposalCount > 9 ? '9+' : pendingProposalCount}
            </span>
          ) : null}
        </button>
      )}
      {open ? (
        <div
          className="home-device-menu-panel"
          ref={panelRef}
          id={listId}
          role="menu"
          aria-label={menuLabel}
          data-testid="home-device-menu-panel"
        >
          <div className="home-device-menu-scroll" data-testid="home-device-menu-scroll">
            {groups.map((group) => (
              <div
                key={group.kind}
                className="home-device-menu-group"
                role="group"
                aria-label={t(group.labelKey)}
                data-testid={`home-device-group-${group.kind}`}
              >
                <div className="home-device-menu-group-label">
                  {t(group.labelKey)}
                </div>
                {group.rows.map((row) => {
                  const selected = row.id === (current?.id ?? currentId)
                  const showRemove =
                    managing && onRemove && row.kind !== 'local'
                  const todoCount = row.origin
                    ? materialTodos.byOrigin[row.origin]?.length ?? 0
                    : 0
                  return (
                    <div
                      key={row.id}
                      className={`home-device-menu-row${selected ? ' is-on' : ''}${showRemove ? ' is-manage' : ''}${row.offline ? ' is-offline' : ''}`}
                      data-testid={`home-device-row-${row.kind}`}
                      data-device-id={row.id}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        aria-current={selected ? 'true' : undefined}
                        className="home-device-menu-row-select"
                        onClick={() => {
                          pulseHostUi('home_device_menu')
                          onSelect(row)
                          setOpen(false)
                        }}
                      >
                        <DeviceRosterRow
                          name={row.name}
                          nameClassName="home-device-menu-row-name"
                          offline={row.offline}
                          statusTestId="home-device-row-status"
                          sub={
                            row.offline
                              ? t('chrome.home.peerOffline')
                              : selected
                                ? t('chrome.home.deviceCurrent')
                                : undefined
                          }
                        />
                        {selected ? (
                          <span
                            className="home-device-menu-row-check"
                            aria-hidden
                          >
                            <svg viewBox="0 0 24 24" width="18" height="18">
                              <path
                                d="M5 12.5l4.5 4.5L19 7.5"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </span>
                        ) : null}
                      </button>
                      {todoCount > 0 && row.origin ? (
                        <button
                          type="button"
                          className="home-material-todo"
                          data-testid="home-material-todo"
                          onClick={(event) => {
                            event.stopPropagation()
                            const origin = row.origin
                            if (!origin) return
                            void fulfillFirstMaterialTodo(origin).then((res) => {
                              setRecordFailOrigin(
                                !res.ok && res.error === 'record_failed' ? origin : null,
                              )
                            })
                          }}
                        >
                          {t('chrome.home.materialTodo')}
                        </button>
                      ) : null}
                      {recordFailOrigin === row.origin ? (
                        <span data-testid="home-material-record-failed">
                          {t('chrome.home.materialRecordFailed')}
                        </span>
                      ) : null}
                      {showRemove && row.kind === 'mine' && row.deviceId ? (
                        <button
                          type="button"
                          className="home-device-menu-row-manage"
                          data-testid={`home-device-rename-${row.id}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            pulseHostUi('home_device_menu')
                            setOpen(false)
                            setRenameRow(row)
                          }}
                        >
                          {t('chrome.home.renameDevice')}
                        </button>
                      ) : null}
                      {showRemove ? (
                        <button
                          type="button"
                          className="home-device-menu-row-remove"
                          data-testid={removeTestId(row)}
                          onClick={(e) => {
                            e.stopPropagation()
                            pulseHostUi('home_device_menu')
                            setOpen(false)
                            setPendingRemove(row)
                          }}
                        >
                          {t('chrome.home.removeDevice')}
                        </button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
          <div
            className="home-device-menu-actions"
            role="group"
            aria-label={t('chrome.home.deviceMenuActions')}
          >
          {linkedTierOn ? (
            <button
              type="button"
              className="home-device-menu-action home-device-menu-action--primary"
              data-testid="home-device-connect-other"
              onClick={() => {
                pulseHostUi('home_device_menu')
                setOpen(false)
                requestLinkedConnectOther()
              }}
            >
              <PlusIcon size={18} />
              <span>{t('chrome.home.connectOther')}</span>
            </button>
          ) : null}
          <div className="home-device-menu-action-pair">
            {linkedTierOn ? (
              <button
                type="button"
                className="home-device-menu-action home-device-menu-action--secondary"
                data-testid="home-device-discover-self"
                onClick={() => {
                  pulseHostUi('home_device_menu')
                  setOpen(false)
                  requestLinkedDiscoverSelf()
                }}
              >
                {t('chrome.home.discoverSelf')}
              </button>
            ) : null}
              {canManage ? (
                <button
                  type="button"
                  className="home-device-menu-action home-device-menu-action--secondary home-device-menu-action--manage"
                  data-testid="home-device-manage"
                  aria-pressed={managing}
                  onClick={() => {
                    pulseHostUi('home_device_menu')
                    setManaging((v) => !v)
                  }}
                >
                  {managing
                    ? t('chrome.home.deviceManageDone')
                    : t('chrome.home.deviceManage')}
                </button>
              ) : null}
            </div>
            {pendingProposalCount > 0 && onOpenProposalInbox ? (
              <button
                type="button"
                className="home-device-menu-action home-device-menu-action--secondary"
                data-testid="home-device-proposal-inbox"
                onClick={() => {
                  pulseHostUi('home_device_menu')
                  setOpen(false)
                  onOpenProposalInbox()
                }}
              >
                {t('chrome.home.proposalInbox')}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {pendingRemove ? (
        <DeviceRemoveConfirm
          name={pendingRemove.name}
          onCancel={() => setPendingRemove(null)}
          onConfirm={() => {
            const row = pendingRemove
            setPendingRemove(null)
            onRemove?.(row)
          }}
        />
      ) : null}
      {renameRow ? (
        <DeviceRenameModal
          name={renameRow.name}
          onCancel={() => setRenameRow(null)}
          onConfirm={(next) => {
            const row = renameRow
            setRenameRow(null)
            if (row.deviceId) renameMineDevice(row.deviceId, next)
          }}
        />
      ) : null}
    </div>
  )
}
