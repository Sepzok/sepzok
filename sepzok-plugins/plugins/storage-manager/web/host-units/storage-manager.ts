import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { renderStorageSettingsBody } from '../storageSettingsBody.tsx'

const STORAGE_SETTINGS_NAV_ORDER = 32

const settingsContributions = [
  {
    point: 'settings.nav',
    id: 'storage',
    pluginId: 'storage-manager',
    order: STORAGE_SETTINGS_NAV_ORDER,
    settingsNav: {
      parent: 'data-privacy',
      titleKey: 'settings.nav.storage',
      previewKey: 'settings.nav.storage.preview',
      targetPage: 'storage',
    },
  },
  {
    point: 'settings.page',
    id: 'settings-page:storage',
    pluginId: 'storage-manager',
    order: STORAGE_SETTINGS_NAV_ORDER,
    settingsPage: {
      pageId: 'storage',
      render: renderStorageSettingsBody,
    },
  },
] satisfies HostContribution[]

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'storage-manager',
  kind: 'capability',
  space: 'storage.manager',
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.nav.storage',
  summaryKey: 'settings.nav.storage.preview',
  catalogVisible: () => false,
}

export const hostRegistration: HostUnitRegistration = {
  contributions: settingsContributions,
}
