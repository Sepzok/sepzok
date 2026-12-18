import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import {
  currentMeshBridge,
  registerMeshBridge,
} from '../../../../src/lib/meshBridge.ts'
import { registerHostNodeSurfaces } from '../../../../src/lib/hostNodeSurfaces.ts'
import { MineDevicePickModal } from '../components/MineDevicePickModal.tsx'
import { MineSlotSwitchBar } from '../components/MineSlotSwitchBar.tsx'
import { hostProbeMineEnv } from '../hostProbeMineEnv.ts'
import { readCapabilityJournal, readMineDeviceSnapshot } from '../capabilityKernel/index.ts'
import * as capabilityPick from '../capabilityPick.ts'
import * as catalog from '../catalog.ts'
import * as hostCapabilityMesh from '../hostCapabilityMesh.ts'
import * as hostSlotCatalog from '../hostSlotCatalog.ts'
import * as invokeMineSlot from '../invokeMineSlot.ts'
import * as mineCapabilities from '../mineCapabilities.ts'
import * as mineDevicePick from '../mineDevicePick.ts'
import * as mineHostShare from '../mineHostShare.ts'
import * as peerInvoke from '../peerInvoke.ts'
import * as writeback from '../writeback.ts'
import {
  meshBindingForPeerOrigin,
  meshEnvIdForHomeScope,
  meshPeerEnvIdFromOrigin,
} from '../meshEnvBindings.ts'
import { parsePeerEnvIdForProvider } from '../environment/peerEnv.ts'
import {
  mineHostMeshExample,
  mineHostMeshExampleEn,
} from '../../platform-examples/mineHostMeshExample.ts'
import { registerExtraConstraintExample } from '../../../../src/lib/agent/constraints/extraExamples.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { meshDirectionContributions } from '../meshDirectionContributions.ts'
import { messages } from '../i18n/index.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'node-mesh',
  kind: 'capability',
  space: HOST_SPACES.nodeMesh,
  provides: [HOST_SPACES.nodeMesh],
  requires: [HOST_SPACES.nodeMine, HOST_SPACES.nodeNearby],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeMesh.title',
  summaryKey: 'settings.hostPlugin.nodeMesh.summary',
}

const meshContributions: HostContribution[] = [
  {
    point: 'environment.provider',
    id: 'peer-env',
    pluginId: 'node-mesh',
    order: 10,
    environmentProvider: {
      parse: parsePeerEnvIdForProvider,
    },
  },
  ...meshDirectionContributions,
]

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: meshContributions,
  install() {
    registerExtraConstraintExample(mineHostMeshExample, mineHostMeshExampleEn)
    registerHostNodeSurfaces({
      MineDevicePickModal,
      MineSlotSwitchBar,
      hostProbeMineEnv,
    })
    if (currentMeshBridge()) return
    const bridge = {
      callHostCapability: capabilityPick.callHostCapability,
      callModuleCapability: capabilityPick.callModuleCapability,
      resolveMineSlot: invokeMineSlot.resolveMineSlot,
      requestSwitchMineDevice: invokeMineSlot.requestSwitchMineDevice,
      writebackBoundEnvironment: writeback.writebackBoundEnvironment,
      writebackPeerViaHttp: writeback.writebackPeerViaHttp,
      listEnvironmentCatalog: catalog.listEnvironmentCatalog,
      listPeerOfflineCatalog: catalog.listPeerOfflineCatalog,
      listAllPeerOfflineCatalog: catalog.listAllPeerOfflineCatalog,
      setPeerCatalogTestOverride: catalog.setPeerCatalogTestOverride,
      listMinePeerOrigins: mineCapabilities.listMinePeerOrigins,
      assertMinePeerOrigin: mineCapabilities.assertMinePeerOrigin,
      readMineDeviceSnapshot,
      readCapabilityJournal,
      listPeerBoundCapabilities: peerInvoke.listPeerBoundCapabilities,
      invokePeerEnvironment: peerInvoke.invokePeerEnvironment,
      setPeerInvokeTestHooks: peerInvoke.setPeerInvokeTestHooks,
      bindMineDevicePick: mineDevicePick.bindMineDevicePick,
      bindMineSlotActiveBar: mineDevicePick.bindMineSlotActiveBar,
      completeMineDevicePick: mineDevicePick.completeMineDevicePick,
      noteMineSlotActive: mineDevicePick.noteMineSlotActive,
      requestMineDevicePick: mineDevicePick.requestMineDevicePick,
      loadMineHostSharePrefs: mineHostShare.loadMineHostSharePrefs,
      saveMineHostSharePrefs: mineHostShare.saveMineHostSharePrefs,
      resolveHostCapabilitySlot: hostCapabilityMesh.resolveHostCapabilitySlot,
      resolveHostCapabilitySlotNoPick: hostCapabilityMesh.resolveHostCapabilitySlotNoPick,
      localHostCapabilityAdverts: hostCapabilityMesh.localHostCapabilityAdverts,
      hostSlotCatalogEntry: hostSlotCatalog.hostSlotCatalogEntry,
      readHostSlotCatalog: () => hostSlotCatalog.HOST_SLOT_CATALOG,
      peerEnvIdFromOrigin: meshPeerEnvIdFromOrigin,
      envIdForHomeScope: meshEnvIdForHomeScope,
      bindingForPeerOrigin: meshBindingForPeerOrigin,
    }
    registerMeshBridge(bridge)
  },
}
