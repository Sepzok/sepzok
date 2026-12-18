import type { HostContribution } from '../../../src/lib/capability/contributions.ts'
import { findSettingsPageBody } from '../../../src/lib/capability/contributions.ts'
import {
  ModulesHubMicNavSection,
  ModulesHubPreferVoiceSection,
} from './modulesHubSections.tsx'

export const speechCaptureModulePanelContributions = [
  {
    point: 'capability.modulePanel',
    id: 'module-panel:speech-prefer-voice',
    pluginId: 'speech-capture',
    order: 10,
    modulePanel: {
      placement: 'hubTop',
      Section: ModulesHubPreferVoiceSection,
    },
  },
  {
    point: 'capability.modulePanel',
    id: 'module-panel:speech-mic',
    pluginId: 'speech-capture',
    order: 20,
    when: (input) => findSettingsPageBody('speech-mic', input) !== null,
    modulePanel: {
      placement: 'advanced',
      Section: ModulesHubMicNavSection,
    },
  },
] satisfies HostContribution[]