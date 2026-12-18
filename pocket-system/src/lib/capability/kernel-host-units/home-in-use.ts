import { resolveHome } from '../hostPluginState.ts'
import type { HostUnitRegistration } from '../hostUnitRegistration.ts'
import type { HostPlugin } from '../hostPluginTypes.ts'
import { HOST_SPACES } from '../hostSpaces.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveHome,
  id: 'home-in-use',
  kind: 'home',
  space: HOST_SPACES.uiHome,
  provides: [HOST_SPACES.uiHome],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.homeInUse.title',
  summaryKey: 'settings.hostPlugin.homeInUse.summary',
}

export const hostRegistration: HostUnitRegistration = {
  ready(input) {
    return input.activeHomePluginId === 'home-in-use'
  },
  apply(ctx, plugin) {
    ctx.provide(plugin.space, { id: plugin.id, kind: 'react' })
  },
}
