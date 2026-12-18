/**
 * companion-page + quick-commands + agent-companion runtime state.
 * Registration lives in registerAgentCompanion.ts.
 */
import type {
  AgentCompanionApi,
  AgentCompanionStage,
  CompanionPageApi,
  CompanionPageDef,
  QuickCommandDef,
  QuickCommandsApi,
} from '../../../src/lib/studio/agentCompanionTypes.ts'

type Listener = () => void

function createBus() {
  const listeners = new Set<Listener>()
  return {
    subscribe(fn: Listener) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    notify() {
      for (const fn of listeners) fn()
    },
  }
}

const pageBus = createBus()
const cmdBus = createBus()
const stageBus = createBus()

const pages = new Map<string, CompanionPageDef>()
let openPageId: string | null = null

const commands = new Map<string, QuickCommandDef>()
/** Per-owner command ids. The foot renders the union, in owner insertion order. */
const commandContributions = new Map<string, string[]>()
let visibleCommandIds: string[] = []
/** Cached for useSyncExternalStore — must be referentially stable when unchanged. */
let visibleCommandsSnap: QuickCommandDef[] = []

const stages = new Map<string, AgentCompanionStage>()
let activeStageId: string | null = null

function refreshVisibleCommandsSnap(): void {
  visibleCommandsSnap = visibleCommandIds
    .map((id) => commands.get(id))
    .filter((c): c is QuickCommandDef => !!c)
}

function rebuildVisibleFromContributions(): void {
  const ids: string[] = []
  for (const list of commandContributions.values()) {
    for (const id of list) {
      if (!ids.includes(id)) ids.push(id)
    }
  }
  visibleCommandIds = ids
  refreshVisibleCommandsSnap()
}

export const companionPageApi: CompanionPageApi = {
  register(page) {
    pages.set(page.id, page)
    pageBus.notify()
  },
  unregister(id) {
    pages.delete(id)
    if (openPageId === id) openPageId = null
    pageBus.notify()
  },
  open(id) {
    if (!pages.has(id)) throw new Error(`定制页不存在：${id}`)
    openPageId = id
    pageBus.notify()
  },
  close() {
    if (openPageId === null) return
    openPageId = null
    pageBus.notify()
  },
  getOpen() {
    return openPageId ? pages.get(openPageId) ?? null : null
  },
  isModalOpen() {
    const open = openPageId ? pages.get(openPageId) : undefined
    if (!open) return false
    return (open.presentation ?? 'modal') === 'modal'
  },
  subscribe: pageBus.subscribe,
}

export const quickCommandsApi: QuickCommandsApi = {
  register(cmd) {
    commands.set(cmd.id, cmd)
    if (visibleCommandIds.includes(cmd.id)) refreshVisibleCommandsSnap()
    cmdBus.notify()
  },
  unregister(id) {
    commands.delete(id)
    for (const [owner, list] of commandContributions) {
      if (!list.includes(id)) continue
      const next = list.filter((x) => x !== id)
      if (next.length === 0) commandContributions.delete(owner)
      else commandContributions.set(owner, next)
    }
    rebuildVisibleFromContributions()
    cmdBus.notify()
  },
  setVisible(ids) {
    this.contribute('', ids)
  },
  contribute(owner, ids) {
    const next = [...ids]
    const prev = commandContributions.get(owner) ?? []
    if (
      next.length === prev.length &&
      next.every((id, i) => id === prev[i])
    ) {
      return
    }
    commandContributions.set(owner, next)
    rebuildVisibleFromContributions()
    cmdBus.notify()
  },
  withdraw(owner) {
    if (!commandContributions.has(owner)) return
    commandContributions.delete(owner)
    rebuildVisibleFromContributions()
    cmdBus.notify()
  },
  listVisible() {
    return visibleCommandsSnap
  },
  subscribe: cmdBus.subscribe,
}

export const agentCompanionApi: AgentCompanionApi = {
  registerStage(stage) {
    stages.set(stage.id, stage)
    stageBus.notify()
  },
  unregisterStage(id) {
    stages.delete(id)
    if (activeStageId === id) activeStageId = null
    stageBus.notify()
  },
  enter(stageId) {
    const stage = stages.get(stageId)
    if (!stage) throw new Error(`阶段不存在：${stageId}`)
    if (stage.face === 'peer') {
      // Peer faces render inline in the host sheet; never stack a modal.
      if (openPageId != null) companionPageApi.close()
    } else {
      companionPageApi.open(stage.pageId)
    }
    quickCommandsApi.contribute(stage.ownerId ?? stage.id, stage.commandIds)
    activeStageId = stageId
    stageBus.notify()
  },
  leave() {
    activeStageId = null
    companionPageApi.close()
    stageBus.notify()
  },
  getActiveStageId() {
    return activeStageId
  },
  getStage(id) {
    return stages.get(id) ?? null
  },
  subscribe: stageBus.subscribe,
}

/** Test helper: wipe registries between cases. */
export function resetAgentCompanionStateForTests(): void {
  pages.clear()
  commands.clear()
  commandContributions.clear()
  stages.clear()
  openPageId = null
  visibleCommandIds = []
  visibleCommandsSnap = []
  activeStageId = null
}