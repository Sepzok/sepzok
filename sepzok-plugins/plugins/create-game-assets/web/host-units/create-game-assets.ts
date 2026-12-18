import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'create-game-assets',
  kind: 'capability',
  space: 'create.gameAssets',
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.storage.kind.assetKitCore',
  summaryKey: 'settings.storage.kind.assetKitCore',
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
      id: 'create.gameAssets',
      pluginId: 'create-game-assets',
      order: 40,
      aiGeneration: {
        capabilityId: 'create.gameAssets',
        idea: {
          id: 'game_assets',
          group: 'intelligence',
          lane: 'device',
          titleKey: 'settings.storage.kind.assetKitCore',
        },
      },
    },
  ],
}
