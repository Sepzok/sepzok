import { useEffect, useMemo } from 'react'
import { usePeerLinkSnapshot } from '../../../../src/lib/mineBridge.ts'
import type { LinkedInfoChrome } from '../../../../src/lib/linkedBridge.ts'
import type { ReplicaPeer } from '../../../../src/lib/replicaBridge.ts'
import { useT } from '../../../../src/lib/i18n/react'
import { normalizePeerOrigin } from './linkedHomePanelShared.ts'

type LinkStatus = ReturnType<typeof usePeerLinkSnapshot>['status']

/** Host tip chrome (status title / paired list) extracted from LinkedHomePanel. */
export function useLinkedInfoChrome({
  status,
  catalogPeer,
  focusPeerOrigin,
  focusPeerLabel,
  mineNode,
  available,
  onInfoChrome,
}: {
  status: LinkStatus
  catalogPeer: ReplicaPeer | null
  focusPeerOrigin: string
  focusPeerLabel: string
  mineNode: boolean
  available: boolean | null
  onInfoChrome?: ((chrome: LinkedInfoChrome) => void) | undefined
}) {
  const t = useT()
  const pairedPeerList = useMemo(
    () => (status?.peers ?? []).filter((p) => p.paired),
    [status?.peers],
  )
  const hasPairedPeers = pairedPeerList.length > 0

  const focusOrigin = normalizePeerOrigin(focusPeerOrigin)
  const focusPeer = focusOrigin
    ? pairedPeerList.find(
        (p) => normalizePeerOrigin(p.origin) === focusOrigin,
      )
    : undefined
  const statusTitle = hasPairedPeers
    ? focusPeerLabel.trim() ||
      focusPeer?.shortCode ||
      focusPeer?.label ||
      catalogPeer?.shortCode ||
      catalogPeer?.label ||
      pairedPeerList[0]?.shortCode ||
      pairedPeerList[0]?.label ||
      t('chrome.home.notConnected')
    : t('chrome.home.notConnected')
  const statusSub = hasPairedPeers
    ? t('chrome.home.swipeLinkedDevices')
    : t('chrome.home.tapForNearby')

  useEffect(() => {
    if (!onInfoChrome || mineNode) return
    // Owner down: keep tip chrome and label scan-only (sheetHost skips the
    // full-page unavailable panel).
    if (available === false) {
      onInfoChrome({
        title: statusTitle,
        subtitle: statusSub,
        hasPairedPeers: false,
      })
      return
    }
    onInfoChrome({
      title: statusTitle,
      subtitle: statusSub,
      titleMono: hasPairedPeers && !focusPeerLabel.trim(),
      hasPairedPeers,
    })
  }, [
    available,
    focusPeerLabel,
    hasPairedPeers,
    mineNode,
    onInfoChrome,
    statusSub,
    statusTitle,
  ])

  return { pairedPeerList, hasPairedPeers, statusTitle, statusSub }
}
