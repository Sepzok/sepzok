import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { registerHostPlugin } from '../../../../src/lib/capability/context.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerHostNodeSurfaces } from '../../../../src/lib/hostNodeSurfaces.ts'
import { registerPairBridge } from '../../../../src/lib/pairBridge.ts'
import { getPairActor, setPairActor } from '../actor.ts'
import { DeviceHomeTier, DeviceMenuView } from '../deviceHomeTier.ts'
import {
  buildHomeDeviceMenuRows,
  currentHomeDeviceRow,
  markOfflineDeviceRows,
} from '../home/homeDeviceRows.ts'
import { removeHomeDevice } from '../home/removeHomeDevice.ts'
import { HomeDeviceMenu } from '../components/HomeDeviceMenu.tsx'
import { notifyPairInboxPublishedIfPair } from '../inboxWatchPrefs.ts'
import { messages } from '../i18n/index.ts'

function NodeBaseSettingsPage(): ReactElement | null {
  const [Page, setPage] = useState<ComponentType | null>(null)
  useEffect(() => {
    let gone = false
    void import('../settingsPage.ts').then((mod) => {
      if (!gone) setPage(() => mod.NodeBaseSettingsPage)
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
    id: 'plugin:node-base',
    pluginId: 'node-base',
    order: 10,
    settingsSection: {
      group: 'devices',
      titleKey: 'settings.node.base.title',
      descriptionKey: 'settings.node.base.preview',
      Page: NodeBaseSettingsPage,
    },
  },
] satisfies HostContribution[]

const contributions = [
  {
    point: 'home.tier',
    id: 'devices',
    pluginId: 'node-base',
    order: 10,
    homeTier: { titleKey: 'chrome.home.deviceMenu', Tier: DeviceHomeTier },
  },
  {
    point: 'device.menu',
    id: 'devices',
    pluginId: 'node-base',
    order: 10,
    deviceMenu: {
      titleKey: 'chrome.home.deviceMenu',
      route: 'devices',
      View: DeviceMenuView,
    },
  },
] satisfies HostContribution[]

export const hostPlugin = {
  resolveState: resolveActive,
  id: 'node-base',
  kind: 'capability',
  space: HOST_SPACES.nodeBase,
  provides: [HOST_SPACES.nodeBase],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeBase.title',
  summaryKey: 'settings.hostPlugin.nodeBase.summary',
  contributions,
} satisfies HostPlugin & { contributions: HostContribution[] }

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: settingsContributions,
  install() {
    registerPairBridge({
      setPairActor,
      getPairActor,
      notifyPairInboxPublishedIfPair,
    })
    registerHostPlugin({
      ...hostPlugin,
      ready: () => true,
      apply: (ctx) => {
        ctx.provide(hostPlugin.space, { id: hostPlugin.id })
      },
    })
    registerHostNodeSurfaces({
      HomeDeviceMenu,
      buildHomeDeviceMenuRows,
      markOfflineDeviceRows,
      currentHomeDeviceRow,
      removeHomeDevice,
    })
  },
}
