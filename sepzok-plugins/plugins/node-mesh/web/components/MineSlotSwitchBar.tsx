import { useEffect, useState } from 'react'
import { useT } from '../../../../src/lib/i18n/react'
import {
  bindMineSlotActiveBar,
  requestSwitchMineDevice,
  type MineSlotActiveInfo,
} from '../../../../src/lib/meshBridge.ts'

/**
 * Host chrome over the light app: shows which device served the last peer
 * (or session.data) result, and「换一台」clears sticky then opens the pick list.
 */
export function MineSlotSwitchBar() {
  const t = useT()
  const [info, setInfo] = useState<MineSlotActiveInfo | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    bindMineSlotActiveBar(setInfo)
    return () => bindMineSlotActiveBar(null)
  }, [])

  if (!info?.showSwitch) return null

  const sensorKind =
    info.slot === 'device.camera'
      ? t('settings.mineDevices.captureKindCamera')
      : info.slot === 'speech.mic'
        ? t('settings.mineDevices.captureKindMic')
        : ''
  const label = sensorKind
    ? t('settings.mineDevices.usingSensor', {
        name: info.deviceName,
        kind: sensorKind,
      })
    : t('settings.mineDevices.usingDevice', { name: info.deviceName })

  return (
    <div className="mine-slot-switch-bar" data-testid="mine-slot-switch-bar">
      <span data-testid="mine-slot-switch-device">{label}</span>
      <button
        type="button"
        className="btn btn-ghost mine-slot-switch-btn"
        data-testid="mine-slot-switch-btn"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          void requestSwitchMineDevice(info.slot).finally(() => setBusy(false))
        }}
      >
        {t('settings.mineDevices.switchDevice')}
      </button>
    </div>
  )
}
