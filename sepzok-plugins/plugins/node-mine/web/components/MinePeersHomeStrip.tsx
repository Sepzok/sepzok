import { useCallback, useEffect, useState } from 'react'
import { useT } from '../../../../src/lib/i18n/react'
import { listMineHomePeerDevices, mineHomePeerOrigin, subscribeMineDevices, type MineDevice } from '../../../../src/lib/mineBridge.ts'
import { peerEnvIdFromOrigin } from '../../../../src/lib/meshBridge.ts'

type Props = {
  /** Selected peer origin (normalized). Empty = this device (local). */
  selectedOrigin?: string
  onOpenPeer: (envId: string, device: MineDevice) => void
}

/**
 * DSH 「我的」左栏名单：本人其它随造节点。
 * 手机首页改用纵向滑动节点页，不再挂这条 strip。
 */
export function MinePeersHomeStrip({ selectedOrigin = '', onOpenPeer }: Props) {
  const t = useT()
  const [peers, setPeers] = useState<MineDevice[]>([])

  const refresh = useCallback(() => {
    setPeers(listMineHomePeerDevices())
  }, [])

  useEffect(() => {
    refresh()
    return subscribeMineDevices(refresh)
  }, [refresh])

  if (peers.length === 0) return null

  const norm = (o: string) => o.trim().replace(/\/+$/, '')

  return (
    <div className="mine-peers-home-strip" data-testid="mine-peers-home-strip">
      <p className="field-hint" data-testid="mine-peers-home-hint">
        {t('chrome.home.minePeersHint')}
      </p>
      <ul className="mine-devices-list" data-testid="mine-peers-home-list">
        {peers.map((d) => {
          const origin = mineHomePeerOrigin(d)
          const envId = origin ? peerEnvIdFromOrigin(origin) : ''
          const selected = Boolean(origin && norm(selectedOrigin) === origin)
          return (
            <li key={d.deviceId} className="mine-devices-row">
              <button
                type="button"
                className={`settings-text-action${selected ? ' is-on' : ''}`}
                data-testid={`mine-peer-home-${d.deviceId}`}
                data-env-id={envId}
                aria-pressed={selected}
                onClick={() => {
                  if (!d.origin) return
                  onOpenPeer(peerEnvIdFromOrigin(d.origin), d)
                }}
              >
                <span data-testid={`mine-peer-home-name-${d.deviceId}`}>
                  {d.name}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
