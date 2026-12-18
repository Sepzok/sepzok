import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { registerHostPlugin } from '../../../../src/lib/capability/context.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import {
  currentLinkedBridge,
  registerLinkedBridge,
  type LinkedBridge,
} from '../../../../src/lib/linkedBridge.ts'
import { requestLinkedConnectOther } from '../home/linkedConnectIntent.ts'
import { requestLinkedDiscoverSelf } from '../home/linkedDiscoverSelfIntent.ts'
import { shouldOfferLinkedSetupAtCreate } from '../intlSetup/linkedSetup.ts'
import { messages } from '../i18n/index.ts'

function LinkedHomeTier(): ReactElement | null {
  return null
}

/**
 * The panel graph reaches the host index. Importing it while this unit is
 * still initializing cycles. Load the screen when the bridge view mounts.
 */
function linkedScreen<P extends object>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
  return function LinkedScreen(props: P): ReactElement | null {
    const [View, setView] = useState<ComponentType<P> | null>(null)
    const [failed, setFailed] = useState<Error | null>(null)
    useEffect(() => {
      let gone = false
      void load().then(
        (Next) => {
          if (!gone) setView(() => Next)
        },
        (err: unknown) => {
          if (!gone) {
            setFailed(err instanceof Error ? err : new Error(String(err)))
          }
        },
      )
      return () => {
        gone = true
      }
    }, [])
    if (failed) throw failed
    return View ? createElement(View, props) : null
  }
}

const LinkedHomePanel = linkedScreen(() =>
  import('../components/LinkedHomePanel.tsx').then((mod) => mod.LinkedHomePanel),
)
const LinkedSetupSheet = linkedScreen(() =>
  import('../components/LinkedSetupSheet.tsx').then((mod) => mod.LinkedSetupSheet),
)
const DshLinkedAdminApp = linkedScreen(() =>
  import('../dsh/DshLinkedAdminApp.tsx').then((mod) => mod.DshLinkedAdminApp),
)
const DshLinkedRailApp = linkedScreen(() =>
  import('../dsh/DshLinkedRailApp.tsx').then((mod) => mod.DshLinkedRailApp),
)

function LinkedSettingsPage(): ReactElement | null {
  const [Page, setPage] = useState<ComponentType | null>(null)
  useEffect(() => {
    let gone = false
    void import('../settingsPage.ts').then((mod) => {
      if (!gone) setPage(() => mod.LinkedSettingsPage)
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
    id: 'plugin:node-linked',
    pluginId: 'node-linked',
    order: 40,
    settingsSection: {
      group: 'devices',
      titleKey: 'settings.hostPlugin.nodeLinked.title',
      descriptionKey: 'settings.hostPlugin.nodeLinked.summary',
      Page: LinkedSettingsPage,
    },
  },
] satisfies HostContribution[]

const contributions = [
  {
    point: 'home.tier',
    id: 'linked',
    pluginId: 'node-linked',
    order: 20,
    homeTier: { titleKey: 'settings.hostPlugin.nodeLinked.title', Tier: LinkedHomeTier },
  },
] satisfies HostContribution[]

export const hostPlugin = {
  resolveState: resolveActive,
  id: 'node-linked',
  kind: 'capability',
  space: 'node.linked',
  provides: ['node.linked'],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeLinked.title',
  summaryKey: 'settings.hostPlugin.nodeLinked.summary',
  contributions,
} satisfies HostPlugin & { contributions: HostContribution[] }

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: settingsContributions,
  install() {
    if (!currentLinkedBridge()) {
      const bridge: LinkedBridge = {
        LinkedHomePanel,
        LinkedSetupSheet,
        DshLinkedAdminApp,
        DshLinkedRailApp,
        requestLinkedConnectOther,
        requestLinkedDiscoverSelf,
        shouldOfferLinkedSetupAtCreate,
      }
      registerLinkedBridge(bridge)
    }
    registerHostPlugin({
      ...hostPlugin,
      contributions: [...contributions, ...settingsContributions],
      ready: () => true,
      apply: (ctx) => {
        ctx.provide(hostPlugin.space, { id: hostPlugin.id })
      },
    })
  },
}
