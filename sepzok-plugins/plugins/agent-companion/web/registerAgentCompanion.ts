import { resolveFiber } from '../../../src/lib/capability/hostPluginState.ts'
import { registerHostPlugin } from '../../../src/lib/capability/context.ts'
import { channelPluginBundled } from '../../../src/lib/capability/hostPluginBundle.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import {
  agentCompanionApi,
  companionPageApi,
  quickCommandsApi,
} from './state.ts'

export function registerCompanionPagePlugin(): void {
  if (!channelPluginBundled('agent-companion')) return
  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'companion-page',
    kind: 'capability',
    space: HOST_SPACES.uiCompanionPage,
    provides: [HOST_SPACES.uiCompanionPage],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.hostPlugin.companionPage.title',
    summaryKey: 'settings.hostPlugin.companionPage.summary',
    catalog: catalogMetaForPluginId('companion-page'),
    settingsVisible: true,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.uiCompanionPage, companionPageApi)
    },
  })
}

export function registerQuickCommandsPlugin(): void {
  if (!channelPluginBundled('agent-companion')) return
  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'quick-commands',
    kind: 'capability',
    space: HOST_SPACES.uiQuickCommands,
    provides: [HOST_SPACES.uiQuickCommands],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.hostPlugin.quickCommands.title',
    summaryKey: 'settings.hostPlugin.quickCommands.summary',
    catalog: catalogMetaForPluginId('quick-commands'),
    settingsVisible: true,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.uiQuickCommands, quickCommandsApi)
    },
  })
}

export function registerAgentCompanionPlugin(): void {
  if (!channelPluginBundled('agent-companion')) return
  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'agent-companion',
    kind: 'capability',
    space: HOST_SPACES.uiAgentCompanion,
    provides: [HOST_SPACES.uiAgentCompanion],
    requires: [HOST_SPACES.uiCompanionPage, HOST_SPACES.uiQuickCommands],
    inject: {
      required: [HOST_SPACES.uiCompanionPage, HOST_SPACES.uiQuickCommands],
    },
    layer: 'L0',
    titleKey: 'settings.hostPlugin.agentCompanion.title',
    summaryKey: 'settings.hostPlugin.agentCompanion.summary',
    catalog: catalogMetaForPluginId('agent-companion'),
    settingsVisible: true,
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.uiAgentCompanion, agentCompanionApi)
    },
  })
}

export function registerAgentCompanionPlugins(): void {
  registerCompanionPagePlugin()
  registerQuickCommandsPlugin()
  registerAgentCompanionPlugin()
}