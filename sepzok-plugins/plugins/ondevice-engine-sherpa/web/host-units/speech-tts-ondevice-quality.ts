import { resolveSpeechDirection } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import { ondeviceSpeechPackCatalogMeta } from '../speechPackCatalogMeta.ts'

export const unitContributes = {
  speech: 'tts',
  speechForm: 'ondevice',
  ondevicePackId: 'speech-tts-ondevice-quality',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveSpeechDirection('tts', 'ondevice'),
  id: 'speech-tts-ondevice-quality',
  kind: 'speech-io',
  space: HOST_SPACES.speechTtsOndeviceQuality,
  provides: [HOST_SPACES.speechTtsOndeviceQuality],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechTtsQuality.title',
  summaryKey: 'settings.hostPlugin.speechTtsQuality.summary',
}

const speechTtsQualityCatalog = ondeviceSpeechPackCatalogMeta('tts', 33)

registerPluginCatalogMeta(hostPlugin.id, speechTtsQualityCatalog)

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  requireCapability: 'ondevice.speech',
  catalog: speechTtsQualityCatalog,
}
