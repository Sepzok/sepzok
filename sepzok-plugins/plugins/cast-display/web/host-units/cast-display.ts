import { createElement, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import { registerHostPlugin } from '../../../../src/lib/capability/context.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'

const DISPLAY_CAST_VIEW_ID = 'display-cast' as const
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import {
  currentCastBridge,
  registerCastBridge,
  type CastBridge,
  type DisplayCastViewProps,
} from '../../../../src/lib/castBridge.ts'
import {
  setDisplayCastIntent,
  beginDisplayCast,
  finishDisplayCast,
  peekDisplayCastIntent,
} from '../displayCast/intent.ts'
import { classifyDisplayScanPayload } from '../displayCast/codes.ts'
import { messages } from '../i18n/index.ts'

function castScreen<P extends object>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
  return function CastScreen(props: P): ReactElement | null {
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

const DisplayCastView = castScreen<DisplayCastViewProps>(() =>
  import('../DisplayCastView.tsx').then((mod) => mod.DisplayCastView),
)

const castContributions: HostContribution[] = [
  {
    point: 'device.menu',
    id: 'display-cast',
    pluginId: 'cast-display',
    order: 5,
    deviceMenu: {
      titleKey: 'settings.hostPlugin.castDisplay.title',
      route: DISPLAY_CAST_VIEW_ID,
      View: DisplayCastView,
    },
  },
]

export const hostPlugin = {
  resolveState: resolveActive,
  id: 'cast-display',
  kind: 'capability',
  space: 'cast.display',
  provides: ['cast.display'],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.castDisplay.title',
  summaryKey: 'settings.hostPlugin.castDisplay.summary',
} satisfies HostPlugin

export const hostRegistration: HostUnitRegistration = {
  messages,
  install() {
    if (!currentCastBridge()) {
      const bridge: CastBridge = {
        hostViewId: DISPLAY_CAST_VIEW_ID,
        DisplayCastView,
        setDisplayCastIntent,
        beginDisplayCast,
        finishDisplayCast,
        peekDisplayCastIntent,
        classifyDisplayScanPayload,
      }
      registerCastBridge(bridge)
    }
    registerHostPlugin({
      ...hostPlugin,
      contributions: castContributions,
      ready: () => true,
      apply: (ctx) => {
        ctx.provide(hostPlugin.space, { id: hostPlugin.id })
      },
    })
  },
}