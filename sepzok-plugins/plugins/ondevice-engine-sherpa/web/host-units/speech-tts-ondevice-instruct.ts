import { resolveSpeechDirection } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import { ondeviceSpeechPackCatalogMeta } from '../speechPackCatalogMeta.ts'

export const unitContributes = {
  speech: 'tts',
  speechForm: 'ondevice',
  ondevicePackId: 'speech-tts-ondevice-instruct',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveSpeechDirection('tts', 'ondevice'),
  id: 'speech-tts-ondevice-instruct',
  kind: 'speech-io',
  space: HOST_SPACES.speechTtsOndeviceInstruct,
  provides: [HOST_SPACES.speechTtsOndeviceInstruct],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechTtsInstruct.title',
  summaryKey: 'settings.hostPlugin.speechTtsInstruct.summary',
}

const speechTtsInstructCatalog = ondeviceSpeechPackCatalogMeta('tts', 35)

registerPluginCatalogMeta(hostPlugin.id, speechTtsInstructCatalog)

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  requireCapability: 'ondevice.speech',
  catalog: speechTtsInstructCatalog,
}
