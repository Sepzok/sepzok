import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import { attachMeshBridge } from '../../../../src/lib/meshBridge.ts'
import { registerHostNodeSurfaces } from '../../../../src/lib/hostNodeSurfaces.ts'
import { MineSensorConsentModal } from '../components/MineSensorConsentModal.tsx'
import { consumePeerMicSnapshot } from '../speech/peerMicChunks.ts'
import * as meshHostSession from '../meshHostSession.ts'
import * as mineSensorConsent from '../mineSensorConsent.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { messages } from '../i18n/index.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'node-mesh-sensor',
  kind: 'capability',
  space: HOST_SPACES.nodeMeshSensor,
  provides: [HOST_SPACES.nodeMeshSensor],
  requires: [HOST_SPACES.nodeMesh],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeMeshSensor.title',
  summaryKey: 'settings.hostPlugin.nodeMeshSensor.summary',
}

function SensorDirectionSettingsSection(): ReactElement | null {
  const [Page, setPage] = useState<ComponentType | null>(null)
  useEffect(() => {
    let gone = false
    void import('../settingsPage.ts').then((mod) => {
      if (!gone) setPage(() => mod.SensorDirectionSettingsPage)
    })
    return () => {
      gone = true
    }
  }, [])
  return Page ? createElement(Page) : null
}

const meshSensorContributions: HostContribution[] = [
  {
    point: 'mesh.direction',
    id: 'sensor',
    pluginId: 'node-mesh-sensor',
    order: 20,
    meshDirection: {
      shareClass: 'sensor',
      slots: ['speech.mic', 'device.camera'],
      shareToggle: {
        pref: 'allowSensors',
        titleKey: 'settings.mineDevices.shareSensors',
        testId: 'mine-host-share-sensors',
      },
    },
  },
  {
    point: 'settings.section',
    id: 'plugin:node-mesh-sensor',
    pluginId: 'node-mesh-sensor',
    order: 51,
    settingsSection: {
      group: 'devices',
      titleKey: 'settings.hostPlugin.nodeMeshSensor.title',
      descriptionKey: 'settings.hostPlugin.nodeMeshSensor.summary',
      Page: SensorDirectionSettingsSection,
    },
  },
]

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: meshSensorContributions,
  install() {
    attachMeshBridge({
      bindMineSensorConsent: mineSensorConsent.bindMineSensorConsent,
      completeMineSensorConsent: mineSensorConsent.completeMineSensorConsent,
      requestMineSensorConsent: mineSensorConsent.requestMineSensorConsent,
      openMinePeerSensorSession: meshHostSession.openMinePeerSensorSession,
      pullMinePeerMicSnapshot: meshHostSession.pullMinePeerMicSnapshot,
      pullMinePeerCameraFrame: meshHostSession.pullMinePeerCameraFrame,
    })
    registerHostNodeSurfaces({
      MineSensorConsentModal,
      consumePeerMicSnapshot,
    })
  },
}
