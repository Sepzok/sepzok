import { useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react'
import type { HomeDeviceRow } from '../../lib/home/homeDeviceRow.ts'
import { publishHomeDeviceDock } from '../../lib/home/homeDeviceDock.ts'
import {
  buildHomeDeviceMenuRows,
  currentHomeDeviceRow,
  markOfflineDeviceRows,
  removeHomeDevice,
} from '../../lib/hostNodeSurfaces.ts'
import { homeTierPresent } from '../../lib/homeDeviceTier.ts'
import type { HomeScope } from '../../lib/library/homeScope.ts'
import { saveHomeScope } from '../../lib/library/homeScope.ts'
import {
  listMineHomePeerDevices,
  mineHomePeerOrigin,
  type MineDevice,
} from '../../lib/mineBridge.ts'
import type { HomeNodeSnapController } from '../../lib/home/homeNodeSnapScroll.ts'
import type { MutableRefObject } from 'react'

export function useInUseHomeDeviceDock(opts: {
  deviceTierOn: boolean
  deviceRowsEpoch: number
  linkedTierOn: boolean
  homeScope: HomeScope
  minePeerOrigin: string
  linkedPeerOrigin: string
  pairedDevices: Array<{ origin: string; label: string }>
  offlineOrigins: Set<string>
  minePeers: MineDevice[]
  pendingProposalCount: number
  setProposalInboxOpen: Dispatch<SetStateAction<boolean>>
  setPairedDevices: Dispatch<
    SetStateAction<Array<{ origin: string; label: string }>>
  >
  setLinkedPeerOrigin: Dispatch<SetStateAction<string>>
  setSelectedMinePeerOrigin: Dispatch<SetStateAction<string>>
  setMinePeers: Dispatch<SetStateAction<MineDevice[]>>
  mineSnapRef: MutableRefObject<HomeNodeSnapController | null>
  linkedSnapRef: MutableRefObject<HomeNodeSnapController | null>
  pendingMineScrollRef: MutableRefObject<number | null>
  pendingLinkedScrollRef: MutableRefObject<number | null>
  pageMeta: { setPageIndex: (n: number) => void }
  clearPagingLabelTimer: () => void
  setPagingLabel: Dispatch<SetStateAction<string | null>>
  t: (key: string, vars?: Record<string, unknown>) => string
}) {
  const {
    deviceTierOn,
    deviceRowsEpoch,
    linkedTierOn,
    homeScope,
    minePeerOrigin,
    linkedPeerOrigin,
    pairedDevices,
    offlineOrigins,
    minePeers,
    pendingProposalCount,
    setProposalInboxOpen,
    setPairedDevices,
    setLinkedPeerOrigin,
    setSelectedMinePeerOrigin,
    setMinePeers,
    mineSnapRef,
    linkedSnapRef,
    pendingMineScrollRef,
    pendingLinkedScrollRef,
    pageMeta,
    clearPagingLabelTimer,
    setPagingLabel,
    t,
  } = opts

  const deviceMenuRows = useMemo(() => {
    const rows = markOfflineDeviceRows(
      buildHomeDeviceMenuRows({
        localName: t('chrome.home.mineNodeLocal'),
        pairedOthers: pairedDevices,
      }),
      offlineOrigins,
    )
    return linkedTierOn ? rows : rows.filter((row) => row.kind !== 'other')
  }, [pairedDevices, t, minePeers, offlineOrigins, linkedTierOn, deviceRowsEpoch])

  const currentDevice = useMemo(
    () =>
      currentHomeDeviceRow({
        homeScope: !linkedTierOn && homeScope === 'linked' ? 'mine' : homeScope,
        minePeerOrigin,
        linkedPeerOrigin:
          !linkedTierOn && homeScope === 'linked' ? '' : linkedPeerOrigin,
        localName: t('chrome.home.mineNodeLocal'),
        pairedOthers: pairedDevices,
      }),
    [
      homeScope,
      minePeerOrigin,
      linkedPeerOrigin,
      pairedDevices,
      t,
      minePeers,
      linkedTierOn,
      deviceRowsEpoch,
    ],
  )

  const selectHomeDevice = (row: HomeDeviceRow) => {
    clearPagingLabelTimer()
    setPagingLabel(null)
    pageMeta.setPageIndex(0)
    if (row.kind === 'local') {
      saveHomeScope('mine')
      setSelectedMinePeerOrigin('')
      setLinkedPeerOrigin('')
      if (mineSnapRef.current) mineSnapRef.current.scrollToIndex(0)
      else pendingMineScrollRef.current = 0
      return
    }
    if (row.kind === 'mine') {
      saveHomeScope('mine')
      const origin = row.origin || ''
      setSelectedMinePeerOrigin(origin)
      setLinkedPeerOrigin('')
      // Menu is store-live; swipe pages may still be catching up — re-read then scroll.
      const peersNow = listMineHomePeerDevices()
      setMinePeers(peersNow)
      const idx = peersNow.findIndex(
        (d) => mineHomePeerOrigin(d) === origin || d.deviceId === row.deviceId,
      )
      if (idx >= 0) {
        const page = idx + 1
        if (mineSnapRef.current) mineSnapRef.current.scrollToIndex(page)
        else pendingMineScrollRef.current = page
      }
      return
    }
    if (!homeTierPresent('linked')) return
    saveHomeScope('linked')
    const origin = row.origin || ''
    setLinkedPeerOrigin(origin)
    setSelectedMinePeerOrigin('')
    const idx = pairedDevices.findIndex((d) => d.origin === origin)
    if (idx >= 0) {
      if (linkedSnapRef.current) linkedSnapRef.current.scrollToIndex(idx)
      else pendingLinkedScrollRef.current = idx
    }
  }

  const onRemoveHomeDevice = (row: HomeDeviceRow) => {
    const wasCurrent = currentDevice.id === row.id
    const result = removeHomeDevice(row)
    if (!result.ok) return
    if (result.origin) {
      const dropped = result.origin.replace(/\/+$/, '')
      setPairedDevices((prev) =>
        prev.filter((d) => d.origin.replace(/\/+$/, '') !== dropped),
      )
      setLinkedPeerOrigin((prev) =>
        prev.replace(/\/+$/, '') === dropped ? '' : prev,
      )
      setSelectedMinePeerOrigin((prev) =>
        prev.replace(/\/+$/, '') === dropped ? '' : prev,
      )
    }
    if (row.kind === 'mine') {
      setMinePeers(listMineHomePeerDevices())
    }
    if (wasCurrent) {
      const local =
        deviceMenuRows.find((r) => r.id === 'local') ??
        ({
          id: 'local',
          kind: 'local',
          name: t('chrome.home.deviceKindLocal'),
        } satisfies HomeDeviceRow)
      selectHomeDevice(local)
    }
  }

  const selectHomeDeviceRef = useRef(selectHomeDevice)
  selectHomeDeviceRef.current = selectHomeDevice
  const onRemoveHomeDeviceRef = useRef(onRemoveHomeDevice)
  onRemoveHomeDeviceRef.current = onRemoveHomeDevice

  useEffect(() => {
    if (!deviceTierOn) {
      publishHomeDeviceDock(null)
      return
    }
    publishHomeDeviceDock({
      rows: deviceMenuRows,
      currentId: currentDevice.id,
      pendingProposalCount,
      onSelect: (row) => selectHomeDeviceRef.current(row),
      onRemove: (row) => onRemoveHomeDeviceRef.current(row),
      onOpenProposalInbox: () => setProposalInboxOpen(true),
    })
    return () => publishHomeDeviceDock(null)
  }, [deviceTierOn, deviceMenuRows, currentDevice.id, pendingProposalCount, setProposalInboxOpen])

  return {
    deviceMenuRows,
    currentDevice,
    selectHomeDevice,
    onRemoveHomeDevice,
  }
}