import { useEffect, useState } from 'react'
import { DeviceRemoveConfirm } from '../../../../src/components/DeviceRemoveConfirm'
import { MineConnectScanCard } from '../../../../src/components/online-settings/MineConnectScanCard'
import { SettingsActionRow } from '../../../../src/components/SettingsActionRow'
import { useT } from '../../../../src/lib/i18n/react'
import { probePeerSpaceMenuHome } from '../../../../src/lib/mineBridge.ts'
import { listMineHomePeerDevices, mineHomePeerOrigin, removeMineDevice, subscribeMineDevices, type MineDevice } from '../../../../src/lib/mineBridge.ts'

type Props = {
  scanBusy?: boolean
  /** When false, only the always-on list (scan CTA lives on the connect sheet). */
  showScanCard?: boolean
  offlineOrigins?: ReadonlySet<string>
  onScan?: () => void
  onRemoved?: () => void
  onOpenNode?: (device: MineDevice) => void
}

/** Paired nodes that advertise owner_bind. Optional scan CTA for older layouts. */
export function OfficialNodesScanSection({
  scanBusy = false,
  showScanCard = true,
  offlineOrigins,
  onScan,
  onRemoved,
  onOpenNode,
}: Props) {
  const t = useT()
  const [removeTarget, setRemoveTarget] = useState<MineDevice | null>(null)
  const [, setStoreTick] = useState(0)
  useEffect(() => subscribeMineDevices(() => setStoreTick((n) => n + 1)), [])
  const peers = listMineHomePeerDevices()
  const probeOrigins = peers
    .map((d) => mineHomePeerOrigin(d))
    .filter((origin) => origin.startsWith('http'))
    .join('\n')
  useEffect(() => {
    for (const origin of probeOrigins.split('\n')) {
      if (!origin) continue
      void probePeerSpaceMenuHome(origin)
    }
  }, [probeOrigins])
  const official = peers.filter((d) => d.ownerBind === true)

  return (
    <div
      className="linked-home-scan-page"
      data-testid="linked-connect-scan-page"
    >
      {showScanCard && onScan ? (
        <div className="linked-home-sheet-block linked-home-sheet-block--start linked-home-sheet-scan">
          <MineConnectScanCard
            busy={scanBusy}
            testId="linked-connect-scan"
            titleKey="chrome.home.connectScanTitle"
            hintKey="chrome.home.connectScanHint"
            onClick={onScan}
          />
        </div>
      ) : null}
      <section
        className="linked-home-sheet-group linked-home-sheet-group--secondary"
        data-testid="linked-official-nodes"
      >
        <h3 className="linked-home-sheet-section">
          {t('chrome.home.officialNodesTitle')}
        </h3>
        {official.length === 0 ? (
          <p className="linked-home-empty" data-testid="linked-official-nodes-empty">
            {t('chrome.home.officialNodesEmpty')}
          </p>
        ) : (
          <ul className="linked-home-peer-list">
            {official.map((device) => {
              const origin = mineHomePeerOrigin(device)
              const offline = offlineOrigins?.has(origin) === true
              return (
                <li key={device.deviceId} className="linked-home-peer-item">
                  <button
                    type="button"
                    className={`linked-home-peer-row${offline ? ' is-offline' : ''}`}
                    data-testid="linked-official-node-row"
                    data-offline={offline ? '1' : '0'}
                    onClick={() => onOpenNode?.(device)}
                  >
                    <span className="linked-home-peer-row-main">
                      <span className="linked-home-peer-code">{device.name}</span>
                      <span className="linked-home-peer-meta">
                        {offline
                          ? t('chrome.home.peerOffline')
                          : t('chrome.home.peerOnline')}
                      </span>
                    </span>
                    <span className="linked-home-peer-row-action">
                      {t('chrome.home.officialNodeManage')}
                    </span>
                  </button>
                  <div className="linked-home-peer-trust">
                    <SettingsActionRow
                      testId={`linked-official-node-remove-${device.deviceId}`}
                      title={t('chrome.home.officialNodeRemove')}
                      danger
                      onClick={() => setRemoveTarget(device)}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {removeTarget ? (
        <DeviceRemoveConfirm
          name={removeTarget.name || removeTarget.deviceId}
          onCancel={() => setRemoveTarget(null)}
          onConfirm={() => {
            const device = removeTarget
            setRemoveTarget(null)
            removeMineDevice(device.deviceId)
            onRemoved?.()
          }}
        />
      ) : null}
    </div>
  )
}
