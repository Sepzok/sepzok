import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { SettingsActionRow } from '../../../../src/components/SettingsActionRow'
import { SettingsToggleRow } from '../../../../src/components/SettingsToggleRow'
import {
  BleDiscoverIcon,
  QrCodeIcon,
  ScanQrIcon,
  WifiDiscoverIcon,
} from '../../../../src/components/icons'
import { setReplicaAutoConnect, setReplicaPeerAffinity, type ReplicaPeer } from '../../../../src/lib/replicaBridge.ts'
import { getMineDevice, isMineDeviceId, isMinePeerOrigin } from '../../../../src/lib/mineBridge.ts'
import { pickFriendlyDeviceName } from '../../../../src/lib/replicaBridge.ts'
import { OfficialNodesScanSection } from '../../../../src/lib/hostedBridge.ts'
import { useT } from '../../../../src/lib/i18n/react'

function peerStatus(peer: ReplicaPeer, t: (key: string) => string) {
  if (!peer.paired) return t('library.runStore.statusNew')
  if (peer.affinity === 'frequent') return t('library.runStore.statusFrequent')
  return peer.autoConnect
    ? t('library.runStore.statusAuto')
    : t('library.runStore.statusManual')
}

/** Connect sheet (device list + scan actions) extracted from LinkedHomePanel. */
export function LinkedConnectSheet({
  sheetHost,
  mineNode,
  sheetOpen,
  sheetOccluded,
  localCode,
  connectSheetScrollRef,
  connectScanBusy,
  scanAbortRef,
  onConnectScan,
  setSheetOpen,
  setDiscoverSelfOpen,
  peers,
  officialListTick,
  setOfficialListTick,
  offlineOrigins,
  catalogPeer,
  busyOrigin,
  onConnect,
  setMineJoinTarget,
  expandedPeerOrigin,
  setExpandedPeerOrigin,
  setForgetTarget,
  refresh,
  onError,
}: {
  sheetHost: boolean
  mineNode: boolean
  sheetOpen: boolean
  sheetOccluded: boolean
  localCode: string
  connectSheetScrollRef: MutableRefObject<HTMLDivElement | null>
  connectScanBusy: boolean
  scanAbortRef: MutableRefObject<AbortController | null>
  onConnectScan: () => Promise<void>
  setSheetOpen: (open: boolean) => void
  setDiscoverSelfOpen: (open: boolean) => void
  peers: ReplicaPeer[]
  officialListTick: number
  setOfficialListTick: Dispatch<SetStateAction<number>>
  offlineOrigins: Set<string>
  catalogPeer: ReplicaPeer | null
  busyOrigin: string
  onConnect: (peer: ReplicaPeer) => Promise<void>
  setMineJoinTarget: (target: {
    deviceId: string
    suggestedName: string
    origin: string
    anonymousId?: string
  } | null) => void
  expandedPeerOrigin: string
  setExpandedPeerOrigin: (origin: string) => void
  setForgetTarget: (peer: ReplicaPeer | null) => void
  refresh: () => Promise<void>
  onError?: (msg: string) => void
}) {
  const t = useT()
  if (!sheetHost || mineNode || !sheetOpen || sheetOccluded) return null
  return (
    <div
      className="linked-home-sheet"
      data-testid="linked-device-sheet"
      role="dialog"
      aria-label={t('library.runStore.nearby')}
    >
      <button
        type="button"
        className="linked-home-sheet-backdrop"
        aria-label={t('chrome.common.close')}
        onClick={() => setSheetOpen(false)}
      />
      <div className="linked-home-sheet-panel linked-home-sheet-panel--connect">
        <div className="linked-home-sheet-head">
          <h2 className="linked-home-sheet-title">
            {t('chrome.home.connectOther')}
          </h2>
          <button
            type="button"
            className="linked-home-sheet-close"
            data-testid="linked-device-sheet-close"
            onClick={() => setSheetOpen(false)}
          >
            {t('chrome.common.close')}
          </button>
        </div>
        <div className="linked-home-sheet-body">
        <div
          className="linked-home-sheet-scroll"
          data-testid="linked-connect-sheet-scroll"
          ref={connectSheetScrollRef}
        >
        <div className="linked-home-sheet-scroll-inner">
        <section className="linked-home-sheet-local">
          <div className="linked-home-sheet-local-main">
            <p className="linked-home-sheet-local-label">
              {t('library.runStore.thisDevice')}
            </p>
            <p
              className="linked-home-sheet-local-code"
              data-testid="linked-local-code"
            >
              {localCode}
            </p>
          </div>
          <p
            className="linked-home-sheet-open-hint"
            data-testid="linked-connect-open-hint"
          >
            {t('chrome.home.connectSheetOpenHint')}
          </p>
          <div
            className="linked-home-sheet-pair-actions"
            data-testid="linked-connect-pair-actions"
            role="group"
            aria-label={t('chrome.home.connectOther')}
          >
            <button
              type="button"
              className="linked-home-sheet-pair-btn linked-home-sheet-pair-btn--primary"
              data-testid="linked-connect-scan"
              data-busy={connectScanBusy ? 'true' : undefined}
              onClick={() => {
                if (connectScanBusy) {
                  scanAbortRef.current?.abort()
                  return
                }
                void onConnectScan()
              }}
            >
              <span className="linked-home-sheet-pair-btn-icon" aria-hidden>
                <ScanQrIcon size={28} />
              </span>
              <span className="linked-home-sheet-pair-btn-label">
                {connectScanBusy
                  ? t('chrome.home.connectScanCancel')
                  : t('chrome.home.connectScanOther')}
              </span>
            </button>
            <button
              type="button"
              className="linked-home-sheet-pair-btn linked-home-sheet-pair-btn--secondary"
              data-testid="linked-connect-show-code"
              onClick={() => {
                setSheetOpen(false)
                setDiscoverSelfOpen(true)
              }}
            >
              <span className="linked-home-sheet-pair-btn-icon" aria-hidden>
                <QrCodeIcon size={28} />
              </span>
              <span className="linked-home-sheet-pair-btn-label">
                {t('chrome.home.connectShowMyCode')}
              </span>
            </button>
          </div>
        </section>
        {(() => {
          void officialListTick
          const minePeers = peers.filter((p) =>
            isMineDeviceId(p.anonymousId || p.origin),
          )
          // Non-mine: keep unpaired nearby for connect; drop paired+offline
          // stubs so the list does not show unusable entries.
          const otherPeers = peers.filter((p) => {
            if (isMineDeviceId(p.anonymousId || p.origin)) return false
            if (isMinePeerOrigin(p.origin)) return false
            if (p.paired && offlineOrigins.has(p.origin)) return false
            return true
          })
          const renderPeer = (peer: ReplicaPeer, mine: boolean) => {
            const active =
              catalogPeer?.origin === peer.origin && peer.paired
            const deviceId = peer.anonymousId || peer.origin
            const mineRow = mine ? getMineDevice(deviceId) : null
            const offline =
              peer.paired && offlineOrigins.has(peer.origin)
            const expanded = expandedPeerOrigin === peer.origin
            return (
              <li key={peer.origin} className="linked-home-peer-item">
                <div className="linked-home-peer-head">
                <button
                  type="button"
                  className={`linked-home-peer-row${
                    active ? ' is-active' : ''
                  }${offline ? ' is-offline' : ''}`}
                  data-testid={
                    mine ? 'linked-peer-mine' : 'linked-peer-code'
                  }
                  data-offline={offline ? '1' : '0'}
                  data-via-ble={peer.seenViaBle ? '1' : '0'}
                  data-via-lan={peer.seenViaLan ? '1' : '0'}
                  data-via-scan={peer.seenViaScan ? '1' : '0'}
                  disabled={busyOrigin === peer.origin}
                  onClick={() => onConnect(peer)}
                >
                  <span
                    className="linked-home-peer-via"
                    aria-hidden
                  >
                    {peer.seenViaBle ? <BleDiscoverIcon /> : null}
                    {peer.seenViaLan ? <WifiDiscoverIcon /> : null}
                    {peer.seenViaScan ? <ScanQrIcon size={14} /> : null}
                  </span>
                  <span className="linked-home-peer-row-main">
                    <span className="linked-home-peer-code">
                      {mine ? (
                        <span
                          className="linked-home-peer-mine-badge"
                          data-testid="linked-peer-mine-badge"
                        >
                          {t('settings.mineDevices.mineBadge')}
                        </span>
                      ) : null}
                      {mineRow?.name ||
                        peer.shortCode ||
                        peer.label}
                    </span>
                    <span className="linked-home-peer-meta">
                      {offline
                        ? t('chrome.home.peerOffline')
                        : mine
                          ? peerStatus(peer, t)
                          : peer.paired &&
                              peer.displayName &&
                              peer.displayName !== peer.shortCode
                            ? `${peer.displayName} · ${peerStatus(peer, t)}`
                            : peerStatus(peer, t)}
                    </span>
                  </span>
                  <span className="linked-home-peer-row-action">
                    {busyOrigin === peer.origin
                      ? t('library.runStore.working')
                      : active
                        ? t('chrome.home.connected')
                        : t('chrome.home.connect')}
                  </span>
                </button>
                {peer.paired && !mine ? (
                  <button
                    type="button"
                    className="linked-home-peer-join-mine"
                    data-testid={`mine-mark-mine-${deviceId}`}
                    onClick={() => {
                      setMineJoinTarget({
                        deviceId,
                        suggestedName: pickFriendlyDeviceName({
                          candidates: [
                            peer.displayName,
                            peer.shortCode,
                            peer.label,
                          ],
                          rejectIds: [
                            deviceId,
                            peer.anonymousId,
                            peer.origin,
                          ],
                          skipShortCode: true,
                        }),
                        origin: peer.origin,
                        anonymousId: peer.anonymousId || undefined,
                      })
                    }}
                  >
                    {t('settings.mineDevices.markMine')}
                  </button>
                ) : null}
                {peer.paired ? (
                  <button
                    type="button"
                    className="linked-home-peer-details-toggle"
                    data-testid={`linked-peer-details-${deviceId}`}
                    aria-expanded={expanded}
                    onClick={() =>
                      setExpandedPeerOrigin(expanded ? '' : peer.origin)
                    }
                  >
                    {expanded
                      ? t('chrome.home.peerDetailsClose')
                      : t('chrome.home.peerDetails')}
                  </button>
                ) : null}
                </div>
                {peer.paired && expanded ? (
                  <div
                    className="linked-home-peer-trust"
                    data-testid="linked-peer-trust"
                  >
                    <SettingsToggleRow
                      title={t('library.runStore.autoConnect')}
                      checked={peer.autoConnect}
                      onChange={async (on) => {
                        try {
                          await setReplicaAutoConnect(peer.origin, on)
                          await refresh()
                        } catch (err) {
                          onError?.(
                            err instanceof Error
                              ? err.message
                              : String(err),
                          )
                        }
                      }}
                    />
                    <SettingsToggleRow
                      title={t('library.runStore.markFrequent')}
                      checked={peer.affinity === 'frequent'}
                      onChange={async (on) => {
                        try {
                          await setReplicaPeerAffinity(
                            peer.origin,
                            on ? 'frequent' : 'none',
                          )
                          await refresh()
                        } catch (err) {
                          onError?.(
                            err instanceof Error
                              ? err.message
                              : String(err),
                          )
                        }
                      }}
                    />
                    <SettingsActionRow
                      testId={`linked-peer-forget-${deviceId}`}
                      title={t('library.runStore.forgetDevice')}
                      danger
                      onClick={() => setForgetTarget(peer)}
                    />
                  </div>
                ) : null}
              </li>
            )
          }
          return (
            <>
              {minePeers.length > 0 ? (
                <section className="linked-home-sheet-group">
                  <h3 className="linked-home-sheet-section">
                    {t('settings.mineDevices.mineSection')}
                  </h3>
                  <ul className="linked-home-peer-list">
                    {minePeers.map((p) => renderPeer(p, true))}
                  </ul>
                </section>
              ) : null}
              <section className="linked-home-sheet-group">
                <h3 className="linked-home-sheet-section">
                  {t('settings.mineDevices.otherSection')}
                </h3>
                {otherPeers.length === 0 ? (
                  <p
                    className="linked-home-empty"
                    data-testid="linked-connect-nearby-empty"
                  >
                    {t('chrome.home.connectNearbyEmpty')}
                  </p>
                ) : (
                  <ul className="linked-home-peer-list">
                    {otherPeers.map((p) => renderPeer(p, false))}
                  </ul>
                )}
              </section>
              <OfficialNodesScanSection
                showScanCard={false}
                offlineOrigins={offlineOrigins}
                onRemoved={() => setOfficialListTick((n) => n + 1)}
              />
            </>
          )
        })()}
        </div>
        </div>
        </div>
      </div>
    </div>
  )
}
