import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { modulesHubNavContribution } from '../../../speech-capture/web/modulesHubNavContribution.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'create-image',
  kind: 'capability',
  space: 'create.image',
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.ai.capability.image_generation',
  summaryKey: 'settings.ai.capability.image_generation',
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
      id: 'create.image',
      pluginId: 'create-image',
      order: 10,
      aiGeneration: {
        capabilityId: 'create.image',
        purposeId: 'image_generation',
        categoryId: 'image_generation',
        categoryLabelKey: 'settings.ai.category.imageGeneration',
        idea: {
          id: 'image',
          group: 'intelligence',
          lane: 'device',
          titleKey: 'studio.createIm.capability.image',
          exampleId: 'ondevice-image-generate',
        },
      },
    },
    modulesHubNavContribution('create-image', 28),
  ],
}
