import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPluginCatalogMeta } from '../../../../src/lib/capability/hostPluginMeta.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'

export const unitContributes = {
  resident: true,
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'ime-pinyin',
  kind: 'speech-io',
  space: HOST_SPACES.imePinyin,
  provides: [HOST_SPACES.imePinyin],
  requires: [HOST_SPACES.speechIme],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.imePinyin.title',
  summaryKey: 'settings.hostPlugin.imePinyin.summary',
}

const imePinyinCatalog: HostPluginCatalogMeta = {
  groupId: 'speech',
  groupOrder: 40,
  order: 13,
  parentId: 'speech-ime',
  dependsOn: ['speech-ime'],
  manageMode: 'core',
  settingsPage: 'keyboard',
  tier: 'primary',
}

registerPluginCatalogMeta(hostPlugin.id, imePinyinCatalog)

export const hostRegistration: HostUnitRegistration = {
  catalog: imePinyinCatalog,
}
