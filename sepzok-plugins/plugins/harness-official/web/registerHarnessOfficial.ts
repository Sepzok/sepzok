import { resolveFiber } from '../../../src/lib/capability/hostPluginState.ts'
import type { HostContribution } from '../../../src/lib/capability/contributions.ts'
import {
  buildHarnessRulesBlock,
  insertHarnessSystemMessageBeforeLastUser,
} from '../../../src/lib/harness/inject.ts'
import { handleHarnessBridgeRequest } from '../../../src/lib/harness/bridge.ts'
import { searchHarnessRules } from '../../../src/lib/harness/search.ts'
import { getHarnessRule } from '../../../src/lib/harness/store.ts'
import { registerHostPlugin } from '../../../src/lib/capability/context.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { channelPluginBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import type { SettingsPage } from '../../../src/lib/settingsNav.ts'
import { renderHarnessSettingsBody } from './harnessSettingsBody.tsx'

const HARNESS_PAGE_IDS = [
  'harness',
  'harness-rules',
  'harness-sessions',
] as const satisfies readonly SettingsPage[]

const HARNESS_PAGE_TITLE_KEYS = {
  harness: 'settings.page.harness',
  'harness-rules': 'settings.page.harness.rules',
  'harness-sessions': 'settings.page.harness.sessions',
} as const satisfies Record<(typeof HARNESS_PAGE_IDS)[number], string>

const harnessSettingsPageContributions = HARNESS_PAGE_IDS.map(
  (pageId, index) => ({
    point: 'settings.page' as const,
    id: `settings-page:${pageId}`,
    pluginId: 'harness-official',
    order: 40 + index,
    settingsPage: {
      pageId,
      titleKey: HARNESS_PAGE_TITLE_KEYS[pageId],
      render: renderHarnessSettingsBody,
    },
  }),
) satisfies HostContribution[]

export function registerHarnessOfficialPlugin(): void {
  if (!channelPluginBundled('harness-official')) return
  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'harness-official',
    kind: 'capability',
    space: HOST_SPACES.harnessRules,
    provides: [HOST_SPACES.harnessRules],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.hostPlugin.harness.title',
    summaryKey: 'settings.hostPlugin.harness.summary',
    catalog: catalogMetaForPluginId('harness-official'),
    settingsVisible: true,
    ready: () => true,
    contributions: [
      {
        point: 'settings.nav',
        id: 'harness-rules',
        pluginId: 'harness-official',
        order: 40,
        settingsNav: {
          parent: 'developer-hub',
          titleKey: 'settings.page.harness',
          targetPage: 'harness',
        },
      },
      ...harnessSettingsPageContributions,
    ],
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.harnessRules, {
        search: searchHarnessRules,
        read: async (id: string) => getHarnessRule(id),
        injectForAiChat: <T extends { role: string; content: unknown }>(
          messages: T[],
          rulesBlock: string,
        ) => insertHarnessSystemMessageBeforeLastUser(messages, rulesBlock),
        buildRulesBlock: buildHarnessRulesBlock,
        handleBridge: handleHarnessBridgeRequest,
      })
    },
  })
}
