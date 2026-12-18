import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'create-3d',
  kind: 'capability',
  space: 'create.3d',
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.ai.capability.mesh_3d',
  summaryKey: 'settings.ai.capability.mesh_3d',
  catalogVisible: () => false,
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
  ready: () => false,
  catalog: {
    groupId: 'capability',
    tier: 'hidden',
    manageMode: 'core',
  },
  contributions: [
    {
      point: 'ai.generation',
      id: 'create.3d',
      pluginId: 'create-3d',
      order: 30,
      aiGeneration: {
        capabilityId: 'create.3d',
        purposeId: 'mesh_3d',
        categoryId: 'mesh_3d',
        categoryLabelKey: 'settings.ai.category.mesh3d',
        idea: {
          id: 'mesh_3d',
          group: 'intelligence',
          lane: 'device',
          titleKey: 'settings.ai.capability.mesh_3d',
        },
      },
    },
  ],
}
