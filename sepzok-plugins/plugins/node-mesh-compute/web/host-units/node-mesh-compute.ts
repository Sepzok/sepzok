import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { messages } from '../i18n/index.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'node-mesh-compute',
  kind: 'capability',
  space: HOST_SPACES.nodeMeshCompute,
  provides: [HOST_SPACES.nodeMeshCompute],
  requires: [HOST_SPACES.nodeMesh],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeMeshCompute.title',
  summaryKey: 'settings.hostPlugin.nodeMeshCompute.summary',
}

function ComputeDirectionSettingsSection(): ReactElement | null {
  const [Page, setPage] = useState<ComponentType | null>(null)
  useEffect(() => {
    let gone = false
    void import('../settingsPage.ts').then((mod) => {
      if (!gone) setPage(() => mod.ComputeDirectionSettingsPage)
    })
    return () => {
      gone = true
    }
  }, [])
  return Page ? createElement(Page) : null
}

const meshComputeContributions: HostContribution[] = [
  {
    point: 'mesh.direction',
    id: 'compute',
    pluginId: 'node-mesh-compute',
    order: 10,
    meshDirection: {
      shareClass: 'compute',
      slots: [
        'chat.reply',
        'vision.ocr',
        'image.generate',
        'speech.asr',
        'speech.tts',
      ],
      shareToggle: {
        pref: 'allowCompute',
        titleKey: 'settings.mineDevices.shareCompute',
        testId: 'mine-host-share-compute',
      },
    },
  },
  {
    point: 'settings.section',
    id: 'plugin:node-mesh-compute',
    pluginId: 'node-mesh-compute',
    order: 50,
    settingsSection: {
      group: 'devices',
      titleKey: 'settings.hostPlugin.nodeMeshCompute.title',
      descriptionKey: 'settings.hostPlugin.nodeMeshCompute.summary',
      Page: ComputeDirectionSettingsSection,
    },
  },
]

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: meshComputeContributions,
}