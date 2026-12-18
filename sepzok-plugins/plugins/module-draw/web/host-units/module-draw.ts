import { resolveDrawModule, catalogVisibleFor } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const unitContributes = {
  hostModule: 'draw',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveDrawModule,
  id: 'module-draw',
  kind: 'host-module',
  space: HOST_SPACES.draw,
  provides: [HOST_SPACES.draw],
  requires: [HOST_SPACES.llmChat],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.draw.title',
  summaryKey: 'settings.hostPlugin.draw.summary',
  catalogVisible: catalogVisibleFor('draw'),
}

export const hostRegistration: HostUnitRegistration = {
  skipWhenHostModulesOff: true,
  catalog: {
    groupId: 'capability',
    groupOrder: 45,
    order: 70,
    dependsOn: ['llm-chat-facade'],
    manageMode: 'conditional',
    settingsPage: 'appAccess',
    tier: 'primary',
  },
  ready(input, gates) {
    return gates.hostModuleEnabled('draw') && input.drawGranted
  },
  apply(ctx, plugin, gates) {
    if (!gates.hostModuleEnabled('draw')) return
    ctx.provide(plugin.space, { id: plugin.id })
  },
}
