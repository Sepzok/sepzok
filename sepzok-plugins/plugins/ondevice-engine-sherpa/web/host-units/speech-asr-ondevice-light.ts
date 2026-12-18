import { resolveSpeechDirection } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerPluginCatalogMeta } from '../../../../src/lib/capability/pluginCatalogRegistry.ts'
import { ondeviceSpeechPackCatalogMeta } from '../speechPackCatalogMeta.ts'

export const unitContributes = {
  speech: 'asr',
  speechForm: 'ondevice',
  ondevicePackId: 'speech-asr-ondevice-light',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveSpeechDirection('asr', 'ondevice'),
  id: 'speech-asr-ondevice-light',
  kind: 'speech-io',
  space: HOST_SPACES.speechAsrOndeviceLight,
  provides: [HOST_SPACES.speechAsrOndeviceLight],
  requires: [HOST_SPACES.speechMic],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechAsrLight.title',
  summaryKey: 'settings.hostPlugin.speechAsrLight.summary',
}

const speechAsrLightCatalog = ondeviceSpeechPackCatalogMeta('asr', 21)

registerPluginCatalogMeta(hostPlugin.id, speechAsrLightCatalog)

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  requireCapability: 'ondevice.speech',
  catalog: speechAsrLightCatalog,
}
