import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { DeviceRemoveConfirm } from '../../../../src/components/DeviceRemoveConfirm'
import { DeviceRosterRow } from '../../../../src/components/DeviceRosterRow'
import { DeviceRenameModal } from '../../../../src/components/DeviceRenameModal'
import { SettingsActionRow } from '../../../../src/components/SettingsActionRow'
import { SettingsToggleRow } from '../../../../src/components/SettingsToggleRow'
import { SettingsGroup } from '../../../../src/components/SettingsGroup'
import { useT } from '../../../../src/lib/i18n/react'
import {
  loadMineHostSharePrefs,
  saveMineHostSharePrefs,
  type MineHostSharePrefs,
} from '../../../../src/lib/meshBridge.ts'
import {
  listMeshShareToggles,
  type ListedMeshShareToggle,
} from '../../../../src/lib/capability/contributions.ts'
import { subscribeHostPlugins } from '../../../../src/lib/capability/context.ts'
import { collectHostRuntimeInput } from '../../../../src/lib/capability/input.ts'
import { cancelMineJoin, ensureLocalMineDevice, getMineDevice, listMineCircleDevices, listPendingMineJoins, loadMineDevicesStore, removeMineDevice, renameMineDevice, subscribeMineDevices, type MineDevice } from '../../../../src/lib/mineBridge.ts'
import { setMinePeerOrigin, isOpenAppReplicaAvailable } from '../../../../src/lib/replicaBridge.ts'
import { recordAndSoftMessage } from '../../../../src/lib/diagnostics/userFacingError.ts'

type Props = {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

const EMPTY_TOGGLES: ListedMeshShareToggle[] = []
let cachedToggleKey = ''
let cachedToggles: ListedMeshShareToggle[] = EMPTY_TOGGLES

/**
 * Share switches of the installed directions. The snapshot is cached by key so
 * useSyncExternalStore sees a stable value while nothing changed.
 */
function readShareToggles(): ListedMeshShareToggle[] {
  const next = listMeshShareToggles(collectHostRuntimeInput())
  const key = next.map((x) => x.id).join('|')
  if (key !== cachedToggleKey) {
    cachedToggleKey = key
    cachedToggles = next.length === 0 ? EMPTY_TOGGLES : next
  }
  return cachedToggles
}

/**
 * Mine device list — manage circle after 加入我的设备.
 * Discovery / pairing lives on home Linked (same sheet as「连接设备」).
 */
export function MineDevicesPanel({ onMessage, onError }: Props) {
  const t = useT()
  const [mine, setMine] = useState<MineDevice[]>([])
  const [pending, setPending] = useState<MineDevice[]>([])
  const [localId, setLocalId] = useState('')
  const [sharePrefs, setSharePrefs] = useState<MineHostSharePrefs | null>(null)
  const [removeTarget, setRemoveTarget] = useState<MineDevice | null>(null)
  const [renameTarget, setRenameTarget] = useState<MineDevice | null>(null)
  const toggles = useSyncExternalStore(
    subscribeHostPlugins,
    readShareToggles,
    () => EMPTY_TOGGLES,
  )

  const refresh = useCallback(() => {
    ensureLocalMineDevice()
    const store = loadMineDevicesStore()
    setLocalId(store.localDeviceId)
    setMine(listMineCircleDevices())
    setPending(listPendingMineJoins())
    setSharePrefs(loadMineHostSharePrefs())
  }, [])

  useEffect(() => {
    refresh()
    return subscribeMineDevices(refresh)
  }, [refresh])

  return (
    <div data-testid="mine-devices-panel">
      <SettingsGroup title={t('settings.mineDevices.title')}>
        {mine.length === 0 ? (
          <p className="settings-section-preview">{t('settings.mineDevices.empty')}</p>
        ) : (
          <ul className="mine-devices-list" data-testid="mine-devices-list">
            {mine.map((d) => (
              <li key={d.deviceId} className="mine-devices-row">
                <DeviceRosterRow
                  name={d.name}
                  nameClassName="mine-devices-name"
                  nameTestId={`mine-device-name-${d.deviceId}`}
                />
                {d.deviceId !== localId ? (
                  <span className="mine-devices-row-actions">
                    <button
                      type="button"
                      className="settings-text-action"
                      data-testid={`mine-device-rename-${d.deviceId}`}
                      onClick={() => setRenameTarget(d)}
                    >
                      {t('chrome.home.renameDevice')}
                    </button>
                    <button
                      type="button"
                      className="settings-text-action is-danger"
                      data-testid={`mine-device-remove-${d.deviceId}`}
                      onClick={() => setRemoveTarget(d)}
                    >
                      {t('settings.mineDevices.remove')}
                    </button>
                  </span>
                ) : (
                  <span className="mine-devices-row-badge">
                    {t('chrome.home.deviceCurrent')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </SettingsGroup>
      {toggles.length > 0 ? (
        <SettingsGroup title={t('settings.mineDevices.shareTitle')}>
          {toggles.map((toggle) => (
            <SettingsToggleRow
              key={toggle.id}
              testId={toggle.testId}
              title={t(toggle.titleKey)}
              checked={sharePrefs ? sharePrefs[toggle.pref] : false}
              onChange={(next) => {
                setSharePrefs((prev) => ({
                  ...(prev ?? loadMineHostSharePrefs()),
                  [toggle.pref]: next,
                }))
                saveMineHostSharePrefs({ [toggle.pref]: next })
              }}
            />
          ))}
        </SettingsGroup>
      ) : null}
      {pending.length > 0 ? (
        <SettingsGroup
          title={t('settings.mineDevices.pendingTitle')}
          footer={
            <span data-testid="mine-devices-pending-hint">
              {t('settings.mineDevices.pendingHint')}
            </span>
          }
        >
          {pending.map((d) => (
            <div
              key={d.deviceId}
              className="mine-devices-pending"
              data-testid={`mine-join-pending-${d.deviceId}`}
            >
              <p className="mine-devices-pending-label">{d.name}</p>
              <SettingsActionRow
                testId={`mine-join-cancel-${d.deviceId}`}
                title={t('settings.mineDevices.cancelPending')}
                onClick={() => {
                  cancelMineJoin(d.deviceId)
                  refresh()
                }}
              />
            </div>
          ))}
        </SettingsGroup>
      ) : null}
      {removeTarget ? (
        <DeviceRemoveConfirm
          name={removeTarget.name}
          onCancel={() => setRemoveTarget(null)}
          onConfirm={() => {
            const d = removeTarget
            setRemoveTarget(null)
            const existing = getMineDevice(d.deviceId)
            removeMineDevice(d.deviceId)
            if (existing?.origin && isOpenAppReplicaAvailable()) {
              void setMinePeerOrigin(existing.origin, false).catch((err) => {
                onError?.(recordAndSoftMessage(err, { tags: ['MineDevicesPanel'] }))
              })
            }
            refresh()
            onMessage?.(t('settings.mineDevices.removed'))
          }}
        />
      ) : null}
      {renameTarget ? (
        <DeviceRenameModal
          name={renameTarget.name}
          onCancel={() => setRenameTarget(null)}
          onConfirm={(next) => {
            const d = renameTarget
            setRenameTarget(null)
            renameMineDevice(d.deviceId, next)
            refresh()
          }}
        />
      ) : null}
    </div>
  )
}
