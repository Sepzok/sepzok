import { editVideo } from '../../../src/lib/video/edit.ts'
import {
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../src/lib/capability/context.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { HOST_SLOTS, registerSlotBackend, unregisterSlotBackend } from '../../../src/lib/capability/slots.ts'
import { hostPlugin as videoEditFacadeHost } from './host-units/video-edit-facade.ts'
import { hostPlugin as videoEditMedia3Host } from './host-units/video-edit-media3.ts'

function editArgs(params: unknown): {
  op: unknown
  startMs?: unknown
  endMs?: unknown
} {
  const root = params && typeof params === 'object' ? (params as Record<string, unknown>) : {}
  const body =
    root.body && typeof root.body === 'object'
      ? (root.body as Record<string, unknown>)
      : root
  return {
    op: body.op,
    startMs: body.startMs,
    endMs: body.endMs,
  }
}

export function registerVideoEditPlugins(): void {
  registerHostPlugin({
    ...videoEditMedia3Host,
    slot: { id: HOST_SLOTS.videoEdit, policy: 'facade', role: 'backend' },
    catalog: catalogMetaForPluginId('video-edit-media3'),
    settingsVisible: false,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.videoEdit, { id: 'video-edit-media3' })
      registerSlotBackend({
        pluginId: 'video-edit-media3',
        slotId: HOST_SLOTS.videoEdit,
        ready: () => true,
        invoke: async (method, params) => {
          if (method !== 'edit') {
            throw new Error(`未知剪辑方法：${method}`)
          }
          return editVideo(editArgs(params))
        },
      })
      ctx.effect(() => () => unregisterSlotBackend('video-edit-media3'))
    },
  } as HostPluginDefinition)

  registerHostPlugin({
    ...videoEditFacadeHost,
    slot: { id: HOST_SLOTS.videoEdit, policy: 'facade', role: 'facade' },
    catalog: catalogMetaForPluginId('video-edit-facade'),
    settingsVisible: false,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.videoEdit, { id: 'video-edit-facade' })
    },
  } as HostPluginDefinition)
}