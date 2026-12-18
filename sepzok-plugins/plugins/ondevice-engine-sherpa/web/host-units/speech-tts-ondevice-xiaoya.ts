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
  ondevicePackId: 'speech-tts-ondevice-xiaoya',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveSpeechDirection('tts', 'ondevice'),
  id: 'speech-tts-ondevice-xiaoya',
  kind: 'speech-io',
  space: HOST_SPACES.speechTtsOndeviceXiaoya,
  provides: [HOST_SPACES.speechTtsOndeviceXiaoya],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechTtsXiaoya.title',
  summaryKey: 'settings.hostPlugin.speechTtsXiaoya.summary',
}

const speechTtsXiaoyaCatalog = ondeviceSpeechPackCatalogMeta('tts', 32)

registerPluginCatalogMeta(hostPlugin.id, speechTtsXiaoyaCatalog)

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  requireCapability: 'ondevice.speech',
  catalog: speechTtsXiaoyaCatalog,
  install() {
    registerBundledSpeechSynthesisListing()
  },
}
