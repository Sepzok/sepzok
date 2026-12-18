import type { HostPluginCatalogMeta } from '../../../../src/lib/capability/hostPluginMeta.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { renderKeyboardSettingsBody } from '../../../../src/lib/settings/keyboardSettingsBody.tsx'

const settingsContributions = [
  {
    point: 'settings.nav',
    id: 'keyboard',
    pluginId: 'speech-ime',
    order: 20,
    settingsNav: {
      parent: 'developer-hub',
      titleKey: 'settings.nav.keyboard',
      previewKey: 'settings.nav.keyboard.preview',
      targetPage: 'keyboard',
      groupTag: 'local',
    },
  },
  {
    point: 'settings.page',
    id: 'settings-page:keyboard',
    pluginId: 'speech-ime',
    order: 20,
    settingsPage: {
      pageId: 'keyboard',
      render: renderKeyboardSettingsBody,
    },
  },
] satisfies HostContribution[]

export const unitContributes = {
  resident: true,
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'speech-ime',
  kind: 'speech-io',
  space: HOST_SPACES.speechIme,
  provides: [HOST_SPACES.speechIme],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechIme.title',
  summaryKey: 'settings.hostPlugin.speechIme.summary',
}

const speechImeCatalog: HostPluginCatalogMeta = {
  groupId: 'speech',
  groupOrder: 40,
  order: 12,
  manageMode: 'core' as const,
  settingsPage: 'keyboard' as const,
  tier: 'primary' as const,
}

registerPluginCatalogMeta(hostPlugin.id, speechImeCatalog)

export const hostRegistration: HostUnitRegistration = {
  contributions: settingsContributions,
  catalog: speechImeCatalog,
}