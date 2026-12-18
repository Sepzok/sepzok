import type { AgentKernelInput } from '../../../src/lib/agent/kernel/agentKernelInput.ts'
import type { StudioAgentRunInput } from '../../../src/lib/agent/runners/types.ts'
import { resolveFiber } from '../../../src/lib/capability/hostPluginState.ts'
import { registerHostPlugin } from '../../../src/lib/capability/context.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { HOST_SLOTS } from '../../../src/lib/capability/slots.ts'
import { channelPluginBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import { renderAppAccessSettingsBody } from './appAccessSettingsBody.tsx'

export function registerAgentOfficialPlugin(): void {
  if (!channelPluginBundled('studio-agent')) return
  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'agent-official',
    kind: 'capability',
    space: HOST_SPACES.agentRuntime,
    provides: [HOST_SPACES.agentRuntime],
    requires: [],
    inject: {
      required: [HOST_SPACES.llmChat],
      optional: [
        HOST_SPACES.harnessRules,
        HOST_SPACES.uiCompanionPage,
        HOST_SPACES.uiQuickCommands,
        HOST_SPACES.uiAgentCompanion,
      ],
    },
    slot: { id: HOST_SLOTS.agentRuntime, policy: 'facade', role: 'facade' },
    layer: 'L0',
    titleKey: 'settings.hostPlugin.agent.title',
    summaryKey: 'settings.hostPlugin.agent.summary',
    catalog: catalogMetaForPluginId('agent-official'),
    settingsVisible: true,
    ready: () => true,
    contributions: [
      {
        point: 'settings.page',
        id: 'settings-page:appAccess',
        pluginId: 'agent-official',
        order: 38,
        settingsPage: {
          pageId: 'appAccess',
          titleKey: 'settings.page.appAccess',
          render: renderAppAccessSettingsBody,
        },
      },
    ],
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.agentRuntime, {
        run: async (options: StudioAgentRunInput) => {
          const { runAppAgent } = await import('../../../src/lib/agent/runners/app.ts')
          return runAppAgent(options)
        },
        runToolLoop: async (options: AgentKernelInput) => {
          const { runToolLoop } = await import('../../../src/lib/agent/kernel/runToolLoop.ts')
          return runToolLoop(options)
        },
      })
    },
  })
}

export function registerStudioOfficialPlugin(): void {
  if (!channelPluginBundled('studio-agent')) return
  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'studio-official',
    kind: 'capability',
    space: HOST_SPACES.studioSurface,
    provides: [HOST_SPACES.studioSurface],
    requires: [],
    inject: { required: [HOST_SPACES.agentRuntime] },
    slot: { id: HOST_SLOTS.studioSurface, policy: 'exclusive', role: 'entry' },
    layer: 'L0',
    titleKey: 'settings.hostPlugin.studio.title',
    summaryKey: 'settings.hostPlugin.studio.summary',
    catalog: catalogMetaForPluginId('studio-official'),
    settingsVisible: true,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.studioSurface, {
        id: 'studio-official',
        kind: 'react',
      })
    },
  })
}
