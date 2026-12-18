import { resolveSpeechDirection } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import { ondeviceSpeechPackCatalogMeta } from '../speechPackCatalogMeta.ts'

export const unitContributes = {
  speech: 'tts',
  speechForm: 'ondevice',
  ondevicePackId: 'speech-tts-ondevice-express',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveSpeechDirection('tts', 'ondevice'),
  id: 'speech-tts-ondevice-express',
  kind: 'speech-io',
  space: HOST_SPACES.speechTtsOndeviceExpress,
  provides: [HOST_SPACES.speechTtsOndeviceExpress],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechTtsExpress.title',
  summaryKey: 'settings.hostPlugin.speechTtsExpress.summary',
}

const speechTtsExpressCatalog = ondeviceSpeechPackCatalogMeta('tts', 34)

registerPluginCatalogMeta(hostPlugin.id, speechTtsExpressCatalog)

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  requireCapability: 'ondevice.speech',
  catalog: speechTtsExpressCatalog,
}
