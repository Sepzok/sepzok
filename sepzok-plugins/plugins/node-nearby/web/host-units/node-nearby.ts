import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import {
  lazyHostSurface,
  registerHostNodeSurfaces,
} from '../../../../src/lib/hostNodeSurfaces.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerReplicaBridge, type ReplicaBridge } from '../../../../src/lib/replicaBridge.ts'
import { shortCodeFromAnonymousId } from '../anonymousLabel.ts'
import { encodeBeacon, OAP_DISCOVER_GROUP, OAP_DISCOVER_PORT, parseBeacon } from '../discover.ts'
import { ensureDiscoverBleTransport } from '../ensureDiscoverBle.ts'
import { isTechnicalDeviceLabel, pickFriendlyDeviceName } from '../friendlyDeviceName.ts'
import {
  localRecordsFromApps,
  mergeRecordMaps,
  syncAppStorageWithPeer,
  writeBackSyncedStorage,
} from '../hostSync.ts'
import {
  acceptMineClaim,
  acceptReplicaOffer,
  alignMinePeerStorage,
  connectReplicaPeer,
  ensureReplicaStarted,
  fetchPeerCatalog,
  fetchReplicaStatus,
  forgetReplicaPeer,
  grantLinkedStorage,
  isOpenAppReplicaAvailable,
  isReplicaSameNetworkError,
  replicaHostCapability,
  nativeReplicaAction,
  noteReplicaPeer,
  peerGetJson,
  probeReplicaPeer,
  probeReplicaPeerDetailed,
  probeWebReplicaSidecar,
  pullPeerPackage,
  pushPeerPackage,
  pushReplicaLanOrigins,
  rejectMineClaim,
  rejectReplicaOffer,
  replaceMineSpacePackagesNative,
  requestMineClaim,
  requestReplicaPair,
  setMinePeerOrigin,
  setMineSpaceAppNative,
  setNativeHostSharePrefs,
  setNativeLinkedStorage,
  setReplicaAutoConnect,
  setReplicaDiscoverChannels,
  setReplicaExposed,
  setReplicaPeerAffinity,
  startShareLan,
  stopShareLan,
  takeMineClaimResolved,
} from '../nativeBridge.ts'
import {
  applyRecordsToAppStorage,
  mergeStorageRecord,
  recordsFromAppStorage,
  storageRecordId,
} from '../storageRecords.ts'
import {
  createReplicaPair,
  pullStorageFromPeer,
  pushPackageToPeer,
  pushStorageToPeer,
} from '../sync.ts'
import { yieldToUi } from '../uiYield.ts'
import { messages } from '../i18n/index.ts'

const afterUiPaint: ReplicaBridge['afterUiPaint'] = () =>
  import('../installPeerApp.ts').then((mod) => mod.afterUiPaint())

const installPeerAppFromOrigin: ReplicaBridge['installPeerAppFromOrigin'] = (opts, deps) =>
  import('../installPeerApp.ts').then((mod) => mod.installPeerAppFromOrigin(opts, deps))

function NodeNearbySettingsPage(): ReactElement | null {
  const [Page, setPage] = useState<ComponentType | null>(null)
  useEffect(() => {
    let gone = false
    void import('../settingsPage.ts').then((mod) => {
      if (!gone) setPage(() => mod.NodeNearbySettingsPage)
    })
    return () => {
      gone = true
    }
  }, [])
  return Page ? createElement(Page) : null
}

const settingsContributions = [
  {
    point: 'settings.section',
    id: 'plugin:node-nearby',
    pluginId: 'node-nearby',
    order: 30,
    settingsSection: {
      group: 'devices',
      titleKey: 'settings.hostPlugin.nodeNearby.title',
      descriptionKey: 'settings.hostPlugin.nodeNearby.summary',
      Page: NodeNearbySettingsPage,
    },
  },
] satisfies HostContribution[]

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'node-nearby',
  kind: 'capability',
  space: HOST_SPACES.nodeNearby,
  provides: [HOST_SPACES.nodeNearby],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeNearby.title',
  summaryKey: 'settings.hostPlugin.nodeNearby.summary',
}

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: settingsContributions,
  install() {
    const bridge: ReplicaBridge = {
      isOpenAppReplicaAvailable,
      fetchReplicaStatus,
      probeReplicaPeerDetailed,
      connectReplicaPeer,
      setMinePeerOrigin,
      yieldToUi,
      syncAppStorageWithPeer,
      applyRecordsToAppStorage,
      storageRecordId,
      mergeStorageRecord,
      recordsFromAppStorage,
      encodeBeacon,
      parseBeacon,
      OAP_DISCOVER_GROUP,
      OAP_DISCOVER_PORT,
      createReplicaPair,
      pullStorageFromPeer,
      pushStorageToPeer,
      pushPackageToPeer,
      localRecordsFromApps,
      writeBackSyncedStorage,
      mergeRecordMaps,
      shortCodeFromAnonymousId,
      ensureDiscoverBleTransport,
      afterUiPaint,
      installPeerAppFromOrigin,
      ensureReplicaStarted,
      fetchPeerCatalog,
      forgetReplicaPeer,
      isReplicaSameNetworkError,
      probeReplicaPeer,
      probeWebReplicaSidecar,
      pullPeerPackage,
      pushReplicaLanOrigins,
      requestReplicaPair,
      setReplicaAutoConnect,
      setReplicaDiscoverChannels,
      setReplicaExposed,
      setReplicaPeerAffinity,
      startShareLan,
      stopShareLan,
      acceptMineClaim,
      rejectMineClaim,
      takeMineClaimResolved,
      acceptReplicaOffer,
      rejectReplicaOffer,
      pushPeerPackage,
      setNativeHostSharePrefs,
      replicaHostCapability,
      nativeReplicaAction,
      peerGetJson,
      noteReplicaPeer,
      requestMineClaim,
      setMineSpaceAppNative,
      replaceMineSpacePackagesNative,
      grantLinkedStorage,
      setNativeLinkedStorage,
      alignMinePeerStorage,
      pickFriendlyDeviceName,
      isTechnicalDeviceLabel,
    }
    registerReplicaBridge(bridge)
    registerHostNodeSurfaces({
      MineJoinConfirmModal: lazyHostSurface(() =>
        import('../components/MineJoinConfirmModal.tsx').then((mod) => mod.MineJoinConfirmModal),
      ),
      PairOfferHostBridge: lazyHostSurface(() =>
        import('../components/PairOfferHostBridge.tsx').then((mod) => mod.PairOfferHostBridge),
      ),
    })
  },
}
