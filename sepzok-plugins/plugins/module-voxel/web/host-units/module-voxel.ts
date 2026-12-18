import { resolveVoxelModule, catalogVisibleFor } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const unitContributes = {
  hostModule: 'voxel',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveVoxelModule,
  id: 'module-voxel',
  kind: 'host-module',
  space: HOST_SPACES.voxel,
  provides: [HOST_SPACES.voxel],
  requires: [HOST_SPACES.llmChat],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.voxel.title',
  summaryKey: 'settings.hostPlugin.voxel.summary',
  catalogVisible: catalogVisibleFor('voxel'),
}

export const hostRegistration: HostUnitRegistration = {
  skipWhenHostModulesOff: true,
  ready(_input, gates) {
    return gates.hostModuleEnabled('voxel')
  },
  apply(ctx, plugin, gates) {
    if (!gates.hostModuleEnabled('voxel')) return
    ctx.provide(plugin.space, { id: plugin.id })
  },
}