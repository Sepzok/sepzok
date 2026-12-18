import type { HostContribution } from '../../../src/lib/capability/contributions.ts'
import type { HostRuntimeInput } from '../../../src/lib/capability/context.ts'
import { modulesSettingsHubVisible } from '../../../src/lib/settings/pluginNavVisibility.ts'

/** Root «语音与模型» row — contributed by speech/on-device plugins, not the open kernel registry. */
export function modulesHubNavContribution(
  pluginId: string,
  order = 26,
): HostContribution {
  return {
    point: 'settings.nav',
    id: 'modules',
    pluginId,
    order,
    when: (input: HostRuntimeInput) => modulesSettingsHubVisible(input),
    settingsNav: {
      parent: 'root',
      targetPage: 'modules',
      titleKey: 'settings.page.modules',
      previewKey: 'settings.nav.speech.preview',
    },
  }
}