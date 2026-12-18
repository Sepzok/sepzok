import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { defaultRemoteUseOpenMode } from '../home/crossDeviceLevel.ts'
import {
  setPeerOpenPref,
  type PeerOpenMode,
} from '../home/peerOpenPrefs.ts'
import { submitRemoteProposal } from '../../../../src/lib/openApp/remoteProposal.ts'
import { loadMineDevicesStore } from '../../../../src/lib/mineBridge.ts'
import { afterUiPaint, installPeerAppFromOrigin, pullPeerPackage } from '../../../../src/lib/replicaBridge.ts'
import { getApp, getAppStorageSnapshot, putApp, replaceAppStorage } from '../../../../src/lib/db.ts'
import {
  bindingForPeerOrigin,
  stampAppBinding,
} from '../../../../src/lib/environment/index.ts'
import { cachePeerAppFromPackJson, getScopeCache, isScopeCacheStorageDirty, listScopeCache, pocketAppFromScopeCache, promoteScopeCacheToLocal } from '../../../../src/lib/mineBridge.ts'
import { useT } from '../../../../src/lib/i18n/react'
import type { PeerCatalogApp, ReplicaPeer } from '../../../../src/lib/replicaBridge.ts'

/** Peer-app open / promote / proposal flow extracted from LinkedHomePanel. */
export function useLinkedPeerAppOpen({
  catalogPeer,
  openTierApp,
  promotePeerId,
  openBusyRef,
  bumpCache,
  setOpenTierApp,
  setOverwriteTarget,
  setOpenBusy,
  setPromoteTarget,
  setPromotePeerId,
  onOpenApp,
  onEditApp,
  onMessage,
  onError,
}: {
  catalogPeer: ReplicaPeer | null
  openTierApp: PeerCatalogApp | null
  promotePeerId: string
  openBusyRef: MutableRefObject<boolean>
  bumpCache: () => void
  setOpenTierApp: Dispatch<SetStateAction<PeerCatalogApp | null>>
  setOverwriteTarget: Dispatch<
    SetStateAction<{ app: PeerCatalogApp; peerOrigin: string } | null>
  >
  setOpenBusy: Dispatch<SetStateAction<boolean>>
  setPromoteTarget: Dispatch<SetStateAction<PeerCatalogApp | null>>
  setPromotePeerId: Dispatch<SetStateAction<string>>
  onOpenApp?: (appId: string) => void
  onEditApp?: (appId: string) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()

  const openOwnData = async (
    peerOrigin: string,
    target: PeerCatalogApp,
  ) => {
    setPeerOpenPref('peer', peerOrigin, target.packageKey, {
      mode: 'own_data',
    })
    const { appId, outcome } = await installPeerAppFromOrigin({
      peerOrigin,
      packageKey: target.packageKey,
      includeLinkedStorage: false,
    })
    const installed = await getApp(appId)
    if (installed) {
      await putApp(
        stampAppBinding(installed, bindingForPeerOrigin(peerOrigin)),
      )
    }
    setOpenTierApp(null)
    if (outcome === 'diverge') {
      onEditApp?.(appId)
      onMessage?.(t('chrome.home.openPeerDiverge'))
    } else if (outcome === 'ahead') {
      onOpenApp?.(appId)
      onMessage?.(t('chrome.home.openPeerAhead'))
    } else {
      onOpenApp?.(appId)
      onMessage?.(t('chrome.home.openPeerApp'))
    }
  }

  const openPeerData = async (
    peerOrigin: string,
    target: PeerCatalogApp,
    opts?: { skipDirtyCheck?: boolean },
  ) => {
    const existing = getScopeCache('peer', peerOrigin, target.packageKey)
    if (existing && !opts?.skipDirtyCheck) {
      const bag = await getAppStorageSnapshot(existing.appId)
      if (isScopeCacheStorageDirty(existing, bag)) {
        setOverwriteTarget({ app: target, peerOrigin })
        setOpenTierApp(null)
        setOpenBusy(false)
        openBusyRef.current = false
        return
      }
    }
    setPeerOpenPref('peer', peerOrigin, target.packageKey, {
      mode: 'peer_data',
    })
    const { packJson } = await pullPeerPackage({
      peerOrigin,
      packageKey: target.packageKey,
      includeLinkedStorage: true,
    })
    const { entry, app, storageBag } = cachePeerAppFromPackJson({
      scope: 'peer',
      peerId: peerOrigin,
      packJson,
      packageKey: target.packageKey,
      includePeerStorage: true,
    })
    await replaceAppStorage(entry.appId, storageBag)
    bumpCache()
    setOpenTierApp(null)
    setOverwriteTarget(null)
    onOpenApp?.(app.id)
    onMessage?.(t('chrome.home.openPeerApp'))
  }

  /** Offline: open last cached follow copy without pulling. */
  const openCachedPeerData = async (
    peerOrigin: string,
    target: PeerCatalogApp,
  ) => {
    const existing = getScopeCache('peer', peerOrigin, target.packageKey)
    if (!existing) {
      onError?.(t('library.runStore.bridgeError'))
      return
    }
    setPeerOpenPref('peer', peerOrigin, target.packageKey, {
      mode: 'peer_data',
    })
    const app = pocketAppFromScopeCache(existing)
    onOpenApp?.(app.id)
    onMessage?.(t('chrome.home.openPeerApp'))
  }

  const openWithTier = async (mode: PeerOpenMode, app?: PeerCatalogApp) => {
    const target = app ?? openTierApp
    if (!target || openBusyRef.current) return
    const peerOrigin = catalogPeer?.origin
    openBusyRef.current = true
    setOpenTierApp(target)
    setOpenBusy(true)
    try {
      await afterUiPaint()
      if (!peerOrigin) {
        // Offline grid: only peer_data cache can open.
        if (mode === 'peer_data') {
          const peerId =
            promotePeerId ||
            listScopeCache('peer').find(
              (c) => c.packageKey === target.packageKey,
            )?.peerId
          if (peerId) {
            await openCachedPeerData(peerId, target)
          } else {
            onError?.(t('library.runStore.bridgeError'))
          }
        } else {
          onError?.(t('chrome.home.linkedGridEmpty'))
        }
        setOpenTierApp(null)
        return
      }
      if (mode === 'own_data') {
        await openOwnData(peerOrigin, target)
      } else {
        await openPeerData(peerOrigin, target)
      }
    } catch (err) {
      // Offline fallback for peer_data when pull fails but cache exists.
      if (mode === 'peer_data' && peerOrigin) {
        const existing = getScopeCache('peer', peerOrigin, target.packageKey)
        if (existing) {
          await openCachedPeerData(peerOrigin, target)
          setOpenTierApp(null)
          return
        }
      }
      onError?.(err instanceof Error ? err.message : String(err))
    } finally {
      openBusyRef.current = false
      setOpenBusy(false)
    }
  }

  const onOpenPeerApp = (
    app: PeerCatalogApp,
    opts?: { fromCacheOnly?: boolean; peerId?: string },
  ) => {
    if (opts?.fromCacheOnly && !catalogPeer) {
      const peerId =
        opts.peerId ||
        listScopeCache('peer').find((c) => c.packageKey === app.packageKey)
          ?.peerId
      if (peerId) {
        void openCachedPeerData(peerId, app)
      }
      return
    }
    if (!catalogPeer) return
    // B layer: default = 在对方设备使用 (peer_data). No dual open-tier pick.
    void openWithTier(defaultRemoteUseOpenMode(), app)
  }

  const onSendProposal = (app: PeerCatalogApp, peerOrigin: string) => {
    void (async () => {
      try {
        const existing = getScopeCache('peer', peerOrigin, app.packageKey)
        if (!existing) {
          onError?.(t('library.runStore.bridgeError'))
          return
        }
        const bag = await getAppStorageSnapshot(existing.appId)
        submitRemoteProposal({
          packageKey: app.packageKey,
          packageName: app.name,
          toAuthorityOrigin: peerOrigin,
          fromDeviceId: loadMineDevicesStore().localDeviceId,
          summary: t('chrome.home.proposalDefaultSummary'),
          storagePatch: bag,
        })
        onMessage?.(t('chrome.home.proposalSent'))
      } catch (err) {
        onError?.(err instanceof Error ? err.message : String(err))
      }
    })()
  }

  const onPromoteToLocal = async (app: PeerCatalogApp) => {
    const peerId =
      promotePeerId ||
      catalogPeer?.origin ||
      listScopeCache('peer').find((c) => c.packageKey === app.packageKey)
        ?.peerId
    if (!peerId) {
      onError?.(t('library.runStore.bridgeError'))
      return
    }
    try {
      const installed = await promoteScopeCacheToLocal(
        {
          scope: 'peer',
          peerId,
          packageKey: app.packageKey,
        },
        {
          loadStorageBag: (appId) => getAppStorageSnapshot(appId),
        },
      )
      setPromoteTarget(null)
      setPromotePeerId('')
      onMessage?.(t('chrome.home.promoteToLocalDone'))
      onOpenApp?.(installed.id)
    } catch (err) {
      onError?.(err instanceof Error ? err.message : String(err))
    }
  }

  return {
    openWithTier,
    onOpenPeerApp,
    onSendProposal,
    onPromoteToLocal,
    openPeerData,
  }
}
