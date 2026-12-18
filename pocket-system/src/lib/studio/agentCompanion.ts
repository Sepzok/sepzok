/**
 * Views and light-app packages use this module — not plugin registrars or plugin state paths.
 */
import { injectHostSpace } from '../capability/context.ts'
import { HOST_SPACES } from '../capability/hostPlugins.ts'
import type {
  AgentCompanionApi,
  CompanionPageApi,
  QuickCommandsApi,
} from './agentCompanionTypes.ts'

export type {
  AgentCompanionApi,
  AgentCompanionStage,
  CompanionPageApi,
  CompanionPageDef,
  CompanionPagePresentation,
  QuickCommandDef,
  QuickCommandsApi,
} from './agentCompanionTypes.ts'

function companionPageSpace(): CompanionPageApi {
  const api = injectHostSpace<CompanionPageApi>(HOST_SPACES.uiCompanionPage)
  if (!api) throw new Error('定制页未装配')
  return api
}

function quickCommandsSpace(): QuickCommandsApi {
  const api = injectHostSpace<QuickCommandsApi>(HOST_SPACES.uiQuickCommands)
  if (!api) throw new Error('快捷指令未装配')
  return api
}

function agentCompanionSpace(): AgentCompanionApi {
  const api = injectHostSpace<AgentCompanionApi>(HOST_SPACES.uiAgentCompanion)
  if (!api) throw new Error('阶段组合未装配')
  return api
}

export const companionPageApi: CompanionPageApi = {
  register: (page) => companionPageSpace().register(page),
  unregister: (id) => companionPageSpace().unregister(id),
  open: (id) => companionPageSpace().open(id),
  close: () => companionPageSpace().close(),
  getOpen: () => companionPageSpace().getOpen(),
  isModalOpen: () => companionPageSpace().isModalOpen(),
  subscribe: (fn) => companionPageSpace().subscribe(fn),
}

export const quickCommandsApi: QuickCommandsApi = {
  register: (cmd) => quickCommandsSpace().register(cmd),
  unregister: (id) => quickCommandsSpace().unregister(id),
  setVisible: (ids) => quickCommandsSpace().setVisible(ids),
  contribute: (owner, ids) => quickCommandsSpace().contribute(owner, ids),
  withdraw: (owner) => quickCommandsSpace().withdraw(owner),
  listVisible: () => quickCommandsSpace().listVisible(),
  subscribe: (fn) => quickCommandsSpace().subscribe(fn),
}

export const agentCompanionApi: AgentCompanionApi = {
  registerStage: (stage) => agentCompanionSpace().registerStage(stage),
  unregisterStage: (id) => agentCompanionSpace().unregisterStage(id),
  enter: (stageId) => agentCompanionSpace().enter(stageId),
  leave: () => agentCompanionSpace().leave(),
  getActiveStageId: () => agentCompanionSpace().getActiveStageId(),
  getStage: (id) => agentCompanionSpace().getStage(id),
  subscribe: (fn) => agentCompanionSpace().subscribe(fn),
}