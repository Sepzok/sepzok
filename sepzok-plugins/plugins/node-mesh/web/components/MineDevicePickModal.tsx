import { useEffect, useState } from 'react'
import { Modal } from '../../../../src/components/Modal'
import { DeviceRosterRow } from '../../../../src/components/DeviceRosterRow'
import { useT } from '../../../../src/lib/i18n/react'
import {
  bindMineDevicePick,
  completeMineDevicePick,
  hostSlotCatalogEntry,
  type HostCapabilitySlot,
  type MineDevicePickCandidate,
} from '../../../../src/lib/meshBridge.ts'

/**
 * Kid-simple: big name buttons only. No origins / envIds on screen.
 * Title names the task (听写 / 回答 / …) from the slot catalog.
 */
export function MineDevicePickModal() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [candidates, setCandidates] = useState<MineDevicePickCandidate[]>([])
  const [titleKey, setTitleKey] = useState('settings.mineDevices.pickDeviceTitle')

  useEffect(() => {
    bindMineDevicePick((next, slot: HostCapabilitySlot, key?: string) => {
      setCandidates(next)
      setTitleKey(
        key ||
          hostSlotCatalogEntry(slot).titleKey ||
          'settings.mineDevices.pickDeviceTitle',
      )
      setOpen(true)
    })
    return () => bindMineDevicePick(null)
  }, [])

  if (!open) return null

  return (
    <Modal
      className="decision-surface"
      title={t(titleKey)}
      cancelLabel={t('settings.mineDevices.confirmCancel')}
      onCancel={() => {
        setOpen(false)
        completeMineDevicePick(null)
      }}
    >
      <div data-testid="mine-device-pick-modal">
        <p className="field-hint" data-testid="mine-device-pick-body">
          {t('settings.mineDevices.pickDeviceBody')}
        </p>
        <ul className="mine-devices-list" data-testid="mine-device-pick-list">
          {candidates.map((c) => (
            <li key={c.origin}>
              <button
                type="button"
                className="mine-devices-row mine-device-pick-btn"
                data-testid="mine-device-pick-item"
                onClick={() => {
                  setOpen(false)
                  completeMineDevicePick(c.origin)
                }}
              >
                <DeviceRosterRow
                  name={c.deviceName}
                  nameClassName="mine-devices-name"
                />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
