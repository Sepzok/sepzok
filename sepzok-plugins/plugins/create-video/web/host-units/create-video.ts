import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'create-video',
  kind: 'capability',
  space: 'create.video',
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.ai.capability.video_generation',
  summaryKey: 'settings.ai.capability.video_generation',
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
      id: 'create.video',
      pluginId: 'create-video',
      order: 20,
      aiGeneration: {
        capabilityId: 'create.video',
        purposeId: 'video_generation',
        categoryId: 'video_generation',
        categoryLabelKey: 'settings.ai.category.videoGeneration',
        idea: {
          id: 'video',
          group: 'intelligence',
          lane: 'device',
          titleKey: 'settings.ai.capability.video_generation',
        },
      },
    },
  ],
}
