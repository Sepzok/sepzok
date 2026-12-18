import { resolveFiber } from '../hostPluginState.ts'
import { onDevicePluginsAllowed } from '../../distribution/mode.ts'
import {
  registerHostPlugin,
  type HostPluginDefinition,
} from '../context.ts'
import { catalogMetaForPluginId } from '../hostPluginMeta.ts'
import type { OnDeviceEngineDecl } from '../ondeviceEngines.generated.ts'
import type { HostContribution } from '../contributions.ts'
import { HOST_SLOTS, registerSlotBackend, unregisterSlotBackend } from '../slots.ts'

type SlotId = (typeof HOST_SLOTS)[keyof typeof HOST_SLOTS]

/**
 * Register one engine plugin's facade and backend from its declaration.
 * The caller is the engine plugin. This file does not name an engine id.
 */
export function registerDeclaredEnginePair(input: {
  engine: OnDeviceEngineDecl
  space: string
  slotId: SlotId
  engineTitleKey: string
  engineSummaryKey: string
  facadeTitleKey: string
  facadeSummaryKey: string
  invoke: (method: string, params: unknown) => Promise<unknown>
  /** Contributions carried by the engine backend (not the facade). */
  contributions?: HostContribution[]
}): void {
  if (!onDevicePluginsAllowed()) return
  const facadeId = input.engine.kernelFacadeId
  if (!facadeId) throw new Error('engine facade is not declared')
  const backendId = input.engine.slotBackendId
  registerHostPlugin({
    resolveState: resolveFiber,
    id: backendId,
    kind: 'capability',
    space: input.space,
    provides: [input.space],
    requires: [],
    slot: { id: input.slotId, policy: 'facade', role: 'backend' },
    layer: 'L0',
    titleKey: input.engineTitleKey,
    summaryKey: input.engineSummaryKey,
    catalog: catalogMetaForPluginId(backendId),
    settingsVisible: false,
    contributions: input.contributions,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(input.space, { id: backendId })
      registerSlotBackend({
        pluginId: backendId,
        slotId: input.slotId,
        ready: () => true,
        invoke: input.invoke,
      })
      ctx.effect(() => () => unregisterSlotBackend(backendId))
    },
  } as HostPluginDefinition)

  registerHostPlugin({
    resolveState: resolveFiber,
    id: facadeId,
    kind: 'capability',
    space: input.space,
    provides: [input.space],
    requires: [],
    slot: { id: input.slotId, policy: 'facade', role: 'facade' },
    layer: 'L0',
    titleKey: input.facadeTitleKey,
    summaryKey: input.facadeSummaryKey,
    catalog: catalogMetaForPluginId(facadeId),
    settingsVisible: false,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(input.space, { id: facadeId })
    },
  } as HostPluginDefinition)
}
