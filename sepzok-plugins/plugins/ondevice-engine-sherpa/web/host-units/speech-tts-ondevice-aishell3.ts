import { resolveSpeechDirection } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import { ondeviceSpeechPackCatalogMeta } from '../speechPackCatalogMeta.ts'
import { registerBundledSpeechSynthesisListing } from '../../../speech-synthesis/web/host-units/speech-synthesis.ts'

export const unitContributes = {
  speech: 'tts',
  speechForm: 'ondevice',
  ondevicePackId: 'speech-tts-ondevice-aishell3',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveSpeechDirection('tts', 'ondevice'),
  id: 'speech-tts-ondevice-aishell3',
  kind: 'speech-io',
  space: HOST_SPACES.speechTtsOndeviceAishell3,
  provides: [HOST_SPACES.speechTtsOndeviceAishell3],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechTtsAishell3.title',
  summaryKey: 'settings.hostPlugin.speechTtsAishell3.summary',
}

const speechTtsAishell3Catalog = ondeviceSpeechPackCatalogMeta('tts', 31)

registerPluginCatalogMeta(hostPlugin.id, speechTtsAishell3Catalog)

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  requireCapability: 'ondevice.speech',
  catalog: speechTtsAishell3Catalog,
  install() {
    registerBundledSpeechSynthesisListing()
  },
}
