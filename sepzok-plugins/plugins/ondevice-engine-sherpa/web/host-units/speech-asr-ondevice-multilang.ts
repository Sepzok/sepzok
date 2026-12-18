import { resolveSpeechDirection } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import { ondeviceSpeechPackCatalogMeta } from '../speechPackCatalogMeta.ts'

export const unitContributes = {
  speech: 'asr',
  speechForm: 'ondevice',
  ondevicePackId: 'speech-asr-ondevice-multilang',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveSpeechDirection('asr', 'ondevice'),
  id: 'speech-asr-ondevice-multilang',
  kind: 'speech-io',
  space: HOST_SPACES.speechAsrOndeviceMultilang,
  provides: [HOST_SPACES.speechAsrOndeviceMultilang],
  requires: [HOST_SPACES.speechMic],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechAsrMultilang.title',
  summaryKey: 'settings.hostPlugin.speechAsrMultilang.summary',
}

const speechAsrMultilangCatalog = ondeviceSpeechPackCatalogMeta('asr', 23)

registerPluginCatalogMeta(hostPlugin.id, speechAsrMultilangCatalog)

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  requireCapability: 'ondevice.speech',
  catalog: speechAsrMultilangCatalog,
}
