import type { HostContribution } from '../../../src/lib/capability/contributions.ts'
import { ModulesHubPreferPlaybackSection } from './modulesHubSections.tsx'

export const speechSynthesisModulePanelContributions = [
  {
    point: 'capability.modulePanel',
    id: 'module-panel:speech-prefer-playback',
    pluginId: 'speech-synthesis',
    order: 15,
    modulePanel: {
      placement: 'hubTop',
      Section: ModulesHubPreferPlaybackSection,
    },
  },
] satisfies HostContribution[]