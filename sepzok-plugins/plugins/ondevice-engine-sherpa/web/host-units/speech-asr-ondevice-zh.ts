import { resolveSpeechDirection } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import { ondeviceSpeechPackCatalogMeta } from '../speechPackCatalogMeta.ts'

export const unitContributes = {
  speech: 'asr',
  speechForm: 'ondevice',
  ondevicePackId: 'speech-asr-ondevice-zh',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveSpeechDirection('asr', 'ondevice'),
  id: 'speech-asr-ondevice-zh',
  kind: 'speech-io',
  space: HOST_SPACES.speechAsrOndeviceZh,
  provides: [HOST_SPACES.speechAsrOndeviceZh],
  requires: [HOST_SPACES.speechMic],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechAsrZh.title',
  summaryKey: 'settings.hostPlugin.speechAsrZh.summary',
}

const speechAsrZhCatalog = ondeviceSpeechPackCatalogMeta('asr', 22)

registerPluginCatalogMeta(hostPlugin.id, speechAsrZhCatalog)

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  requireCapability: 'ondevice.speech',
  catalog: speechAsrZhCatalog,
}
