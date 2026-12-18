import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import { registerHostPlugin } from '../../../../src/lib/capability/context.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import {
  currentTransferBridge,
  registerTransferBridge,
  type NearbyTransferPanelProps,
  type TransferBridge,
} from '../../../../src/lib/transferBridge.ts'
import { setNearbyReceiveIntent } from '../packageTransfer/intent.ts'
import { messages } from '../i18n/index.ts'

function transferScreen<P extends object>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
  return function TransferScreen(props: P): ReactElement | null {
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

const NearbyTransferPanel = transferScreen<NearbyTransferPanelProps>(() =>
  import('../NearbyTransferPanel.tsx').then((mod) => mod.NearbyTransferPanel),
)

export const hostPlugin = {
  resolveState: resolveActive,
  id: 'nearby-transfer',
  kind: 'capability',
  space: 'nearby.transfer',
  provides: ['nearby.transfer'],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nearbyTransfer.title',
  summaryKey: 'settings.hostPlugin.nearbyTransfer.summary',
} satisfies HostPlugin

export const hostRegistration: HostUnitRegistration = {
  messages,
  install() {
    if (!currentTransferBridge()) {
      const bridge: TransferBridge = {
        NearbyTransferPanel,
        setNearbyReceiveIntent,
        cancelNearbyTransfer: () =>
          import('../packageTransfer/session.ts').then((mod) => mod.cancelNearbyTransfer()),
      }
      registerTransferBridge(bridge)
    }
    registerHostPlugin({
      ...hostPlugin,
      ready: () => true,
      apply: (ctx) => {
        ctx.provide(hostPlugin.space, { id: hostPlugin.id })
      },
    })
  },
}