import '../speechCloudCatalog.ts'
import type { HostPluginCatalogMeta } from '../../../../src/lib/capability/hostPluginMeta.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { renderSpeechSettingsBody } from '../../../speech-capture/web/speechSettingsBody.tsx'

export const unitContributes = {
  resident: true,
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'speech-tts-facade',
  kind: 'speech-io',
  space: HOST_SPACES.speechTts,
  provides: [HOST_SPACES.speechTts],
  requires: ['speech.synthesis'],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechTtsFacade.title',
  summaryKey: 'settings.hostPlugin.speechTtsFacade.summary',
}

export const speechTtsFacadeContributions = [
  {
    point: 'settings.page',
    id: 'settings-page:speech-emotion-engine',
    pluginId: 'speech-tts-facade',
    order: 10,
    settingsPage: {
      pageId: 'speech-emotion-engine',
      hub: 'modules',
      titleKey: 'settings.page.speech.emotionEngine',
      render: renderSpeechSettingsBody,
    },
  },
] satisfies HostContribution[]

const speechTtsFacadeCatalog: HostPluginCatalogMeta = {
  groupId: 'speech',
  groupOrder: 40,
  order: 29,
  manageMode: 'core' as const,
  tier: 'primary' as const,
}

registerPluginCatalogMeta(hostPlugin.id, speechTtsFacadeCatalog)

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
  skipGeneric: true,
  contributions: speechTtsFacadeContributions,
  catalog: speechTtsFacadeCatalog,
}
