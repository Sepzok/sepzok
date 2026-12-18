import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { registerHostPlugin } from '../../../../src/lib/capability/context.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import {
  currentHostedBridge,
  registerHostedBridge,
  type HostedBridge,
  type OfficialNodesScanSectionProps,
} from '../../../../src/lib/hostedBridge.ts'
import { messages } from '../i18n/index.ts'

/**
 * The lab imports the host menu grid, and that graph reaches the host index.
 * Importing it while this unit is still initializing cycles. Load the screen
 * when the bridge view mounts.
 */
function hostedScreen<P extends object>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
  return function HostedScreen(props: P): ReactElement | null {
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

const OfficialNodesScanSection = hostedScreen<OfficialNodesScanSectionProps>(() =>
  import('../components/OfficialNodesScanSection.tsx').then((mod) => mod.OfficialNodesScanSection),
)
const DshSaasLabApp = hostedScreen(() =>
  import('../dsh/DshSaasLabApp.tsx').then((mod) => mod.DshSaasLabApp),
)

function HostedSettingsPage(): ReactElement | null {
  const [Page, setPage] = useState<ComponentType | null>(null)
  useEffect(() => {
    let gone = false
    void import('../settingsPage.ts').then((mod) => {
      if (!gone) setPage(() => mod.HostedSettingsPage)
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
    id: 'plugin:node-hosted',
    pluginId: 'node-hosted',
    order: 45,
    settingsSection: {
      group: 'devices',
      titleKey: 'settings.hostPlugin.nodeHosted.title',
      descriptionKey: 'settings.hostPlugin.nodeHosted.summary',
      Page: HostedSettingsPage,
    },
  },
] satisfies HostContribution[]

export const hostPlugin = {
  resolveState: resolveActive,
  id: 'node-hosted',
  kind: 'capability',
  space: 'node.hosted',
  provides: ['node.hosted'],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeHosted.title',
  summaryKey: 'settings.hostPlugin.nodeHosted.summary',
} satisfies HostPlugin

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: settingsContributions,
  install() {
    if (!currentHostedBridge()) {
      const bridge: HostedBridge = {
        OfficialNodesScanSection,
        DshSaasLabApp,
      }
      registerHostedBridge(bridge)
    }
    registerHostPlugin({
      ...hostPlugin,
      contributions: settingsContributions,
      ready: () => true,
      apply: (ctx) => {
        ctx.provide(hostPlugin.space, { id: hostPlugin.id })
      },
    })
  },
}
