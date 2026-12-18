import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { registerCapabilityModule } from '../../../../src/lib/capability/modules/registry.ts'
import { SPEECH_ASR_CLOUD_ID } from '../../../../src/lib/speech/ondevice/ids.ts'
import { createSpeechModuleItemPanel } from '../speechModuleItemPanel.tsx'
import { modulesHubNavContribution } from '../modulesHubNavContribution.ts'
export const unitContributes = {
  speech: 'capture',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'speech-capture',
  kind: 'speech-io',
  space: 'speech.capture',
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechCapture.title',
  summaryKey: 'settings.hostPlugin.speechCapture.summary',
}

export const hostRegistration: HostUnitRegistration = {
  contributions: [modulesHubNavContribution('speech-capture')],
  install() {
    registerCapabilityModule({
      id: SPEECH_ASR_CLOUD_ID,
      slot: 'asr',
      titleKey: 'settings.speech.cloudAsrTitle',
      install: 'none',
      source: 'official',
      needsSignIn: true,
      settingsPanel: createSpeechModuleItemPanel(SPEECH_ASR_CLOUD_ID),
    })
  },
}
