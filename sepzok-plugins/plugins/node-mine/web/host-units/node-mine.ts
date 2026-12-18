import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerHostNodeSurfaces } from '../../../../src/lib/hostNodeSurfaces.ts'
import { registerMineBridge, type MineBridge } from '../../../../src/lib/mineBridge.ts'
import { MineClaimHostBridge } from '../components/MineClaimHostBridge.tsx'
import { MinePeerMenuGrid } from '../components/MinePeerMenuGrid.tsx'
import {
  MineShareScopeModal,
  shareToMineMenuLabel,
} from '../components/MineShareScopeModal.tsx'
import { PeerSpaceSurfaceView } from '../components/PeerSpaceSurfaceView.tsx'
import { DshMineAdminApp } from '../dsh/DshMineAdminApp.tsx'
import { DshMineRailApp } from '../dsh/DshMineRailApp.tsx'
import { hostProbeMineDevices } from '../hostProbeMine.ts'
import * as align from '../edition/align.ts'
import * as peerResolve from '../edition/peerResolve.ts'
import * as threeWay from '../edition/threeWay.ts'
import * as createJob from '../mineDevices/createJob.ts'
import * as hostedOwnerBind from '../mineDevices/hostedOwnerBind.ts'
import * as join from '../mineDevices/join.ts'
import * as mineHomePeers from '../mineDevices/mineHomePeers.ts'
import * as mineShareScope from '../mineDevices/mineShareScope.ts'
import * as openRecordLive from '../mineDevices/openRecordLive.ts'
import * as pairPayload from '../mineDevices/pairPayload.ts'
import * as peerHostLeaf from '../mineDevices/peerHostLeaf.ts'
import * as peerLinkStability from '../mineDevices/peerLinkStability.ts'
import * as peerLinkStore from '../mineDevices/peerLinkStore.ts'
import * as peerScanFlow from '../mineDevices/peerScanFlow.ts'
import * as peerSpaceSurface from '../mineDevices/peerSpaceSurface.ts'
import * as peerSync from '../mineDevices/peerSync.ts'
import * as recordSync from '../mineDevices/recordSync.ts'
import * as recordTips from '../mineDevices/recordTips.ts'
import * as spaceMenuHome from '../mineDevices/spaceMenuHome.ts'
import * as startMineClaim from '../mineDevices/startMineClaim.ts'
import * as store from '../mineDevices/store.ts'
import * as appFromCache from '../scopeCache/appFromCache.ts'
import * as cacheFromPack from '../scopeCache/cacheFromPack.ts'
import * as digest from '../scopeCache/digest.ts'
import * as dirty from '../scopeCache/dirty.ts'
import * as ids from '../scopeCache/ids.ts'
import * as promote from '../scopeCache/promote.ts'
import * as scopeStore from '../scopeCache/store.ts'
import { messages } from '../i18n/index.ts'

function DeviceSettingsPage(): ReactElement | null {
  const [Page, setPage] = useState<ComponentType | null>(null)
  useEffect(() => {
    let gone = false
    void import('../deviceSettingsPage.ts').then((mod) => {
      if (!gone) setPage(() => mod.DeviceSettingsPage)
    })
    return () => {
      gone = true
    }
  }, [])
  return Page ? createElement(Page) : null
}

const deviceSettingsContributions = [
  {
    point: 'settings.section',
    id: 'plugin:node-mine',
    pluginId: 'node-mine',
    order: 20,
    settingsSection: {
      group: 'devices',
      titleKey: 'settings.mineDevices.circleTitle',
      descriptionKey: 'settings.mineDevices.circlePreview',
      Page: DeviceSettingsPage,
    },
  },
] satisfies HostContribution[]

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'node-mine',
  kind: 'capability',
  space: HOST_SPACES.nodeMine,
  provides: [HOST_SPACES.nodeMine],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeMine.title',
  summaryKey: 'settings.hostPlugin.nodeMine.summary',
}

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: deviceSettingsContributions,
  install() {
    registerHostNodeSurfaces({
      PeerSpaceSurfaceView,
      MineClaimHostBridge,
      MineShareScopeModal,
      shareToMineMenuLabel,
      MinePeerMenuGrid,
      DshMineAdminApp,
      DshMineRailApp,
      hostProbeMineDevices,
    })
    const bridge: MineBridge = {
      ...align,
      ...peerResolve,
      ...threeWay,
      ...createJob,
      ...hostedOwnerBind,
      ...join,
      ...mineHomePeers,
      ...mineShareScope,
      ...openRecordLive,
      ...pairPayload,
      ...peerHostLeaf,
      ...peerLinkStability,
      ...peerLinkStore,
      ...peerScanFlow,
      ...peerSpaceSurface,
      ...peerSync,
      ...recordSync,
      ...recordTips,
      ...spaceMenuHome,
      ...startMineClaim,
      ...store,
      ...appFromCache,
      ...cacheFromPack,
      ...digest,
      ...dirty,
      ...ids,
      ...promote,
      ...scopeStore,
    }
    registerMineBridge(bridge)
  },
}
