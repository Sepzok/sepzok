import '../speechCloudCatalog.ts'
import type { HostPluginCatalogMeta } from '../../../../src/lib/capability/hostPluginMeta.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { renderSpeechSettingsBody } from '../speechSettingsBody.tsx'

export const unitContributes = {
  resident: true,
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'speech-asr-facade',
  kind: 'speech-io',
  space: HOST_SPACES.speechAsr,
  provides: [HOST_SPACES.speechAsr],
  requires: ['speech.capture'],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechAsrFacade.title',
  summaryKey: 'settings.hostPlugin.speechAsrFacade.summary',
}

export const speechAsrFacadeContributions = [
  {
    point: 'settings.page',
    id: 'settings-page:speech-engine',
    pluginId: 'speech-asr-facade',
    order: 10,
    settingsPage: {
      pageId: 'speech-engine',
      hub: 'modules',
      titleKey: 'settings.page.speech.engine',
      render: renderSpeechSettingsBody,
    },
  },
] satisfies HostContribution[]

const speechAsrFacadeCatalog: HostPluginCatalogMeta = {
  groupId: 'speech',
  groupOrder: 40,
  order: 19,
  manageMode: 'core' as const,
  tier: 'primary' as const,
}

registerPluginCatalogMeta(hostPlugin.id, speechAsrFacadeCatalog)

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
  skipGeneric: true,
  contributions: speechAsrFacadeContributions,
  catalog: speechAsrFacadeCatalog,
}
