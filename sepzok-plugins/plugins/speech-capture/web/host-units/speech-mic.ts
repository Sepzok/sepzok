import type { HostPluginCatalogMeta } from '../../../../src/lib/capability/hostPluginMeta.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { renderSpeechSettingsBody } from '../speechSettingsBody.tsx'

export const unitContributes = {
  speech: 'mic',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'speech-mic',
  kind: 'speech-io',
  space: HOST_SPACES.speechMic,
  provides: [HOST_SPACES.speechMic],
  requires: ['speech.capture'],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechMic.title',
  summaryKey: 'settings.hostPlugin.speechMic.summary',
}

const settingsContributions = [
  {
    point: 'settings.page',
    id: 'settings-page:speech-mic',
    pluginId: 'speech-mic',
    order: 10,
    settingsPage: {
      pageId: 'speech-mic',
      hub: 'modules',
      titleKey: 'settings.page.speech.mic',
      render: renderSpeechSettingsBody,
    },
  },
] satisfies HostContribution[]

const speechMicCatalog: HostPluginCatalogMeta = {
  groupId: 'speech',
  groupOrder: 40,
  order: 10,
  manageMode: 'core' as const,
  settingsPage: 'speech' as const,
  tier: 'primary' as const,
}

registerPluginCatalogMeta(hostPlugin.id, speechMicCatalog)

export const hostRegistration: HostUnitRegistration = {
  contributions: settingsContributions,
  catalog: speechMicCatalog,
}
