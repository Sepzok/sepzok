import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { attachMeshBridge } from '../../../../src/lib/meshBridge.ts'
import { registerHostNodeSurfaces } from '../../../../src/lib/hostNodeSurfaces.ts'
import { SessionDataConsentModal } from '../components/SessionDataConsentModal.tsx'
import * as sessionDataHost from '../sessionDataHost.ts'
import * as sessionDataVerb from '../sessionDataVerb.ts'
import { messages } from '../i18n/index.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'node-mesh-data',
  kind: 'capability',
  space: HOST_SPACES.nodeMeshData,
  provides: [HOST_SPACES.nodeMeshData],
  requires: [HOST_SPACES.nodeMesh],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeMeshData.title',
  summaryKey: 'settings.hostPlugin.nodeMeshData.summary',
}

function DataDirectionSettingsSection(): ReactElement | null {
  const [Page, setPage] = useState<ComponentType | null>(null)
  useEffect(() => {
    let gone = false
    void import('../settingsPage.ts').then((mod) => {
      if (!gone) setPage(() => mod.DataDirectionSettingsPage)
    })
    return () => {
      gone = true
    }
  }, [])
  return Page ? createElement(Page) : null
}

const meshDataContributions: HostContribution[] = [
  {
    point: 'mesh.direction',
    id: 'data',
    pluginId: 'node-mesh-data',
    order: 30,
    meshDirection: {
      shareClass: 'session',
      slots: ['session.data'],
      shareToggle: {
        pref: 'allowSession',
        titleKey: 'settings.mineDevices.shareSession',
        testId: 'mine-host-share-session',
      },
    },
  },
  {
    point: 'settings.section',
    id: 'plugin:node-mesh-data',
    pluginId: 'node-mesh-data',
    order: 52,
    settingsSection: {
      group: 'devices',
      titleKey: 'settings.hostPlugin.nodeMeshData.title',
      descriptionKey: 'settings.hostPlugin.nodeMeshData.summary',
      Page: DataDirectionSettingsSection,
    },
  },
]

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: meshDataContributions,
  install() {
    attachMeshBridge({
      registerSessionDataHealthProbe: sessionDataHost.registerSessionDataHealthProbe,
      bindSessionDataSpacePick: sessionDataHost.bindSessionDataSpacePick,
      bindSessionDataConsent: sessionDataHost.bindSessionDataConsent,
      openSessionDataBinding: sessionDataHost.openSessionDataBinding,
      runSessionDataVerb: sessionDataHost.runSessionDataVerb,
      closeSessionDataBinding: sessionDataHost.closeSessionDataBinding,
      planSessionDataHttp: sessionDataVerb.planSessionDataHttp,
      probeSessionDataHealth: sessionDataVerb.probeSessionDataHealth,
    })
    registerHostNodeSurfaces({ SessionDataConsentModal })
    sessionDataHost.registerSessionDataHealthProbe()
  },
}
